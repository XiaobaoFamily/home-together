begin;
create or replace function public.complete_task(p_instance_id uuid, p_note text default null)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  instance_row public.task_instances%rowtype;
  template_row public.task_templates%rowtype;
  household_timezone text;
  completion_id uuid;
  next_date date;
begin
  select * into instance_row from public.task_instances where id = p_instance_id for update;
  if instance_row.id is null or not public.is_household_member(instance_row.household_id) then
    raise exception 'Access denied';
  end if;
  if instance_row.status = 'completed' then return null; end if;

  select * into template_row from public.task_templates where id = instance_row.template_id for update;
  if not template_row.active then raise exception '请先恢复这项家务'; end if;
  select timezone into household_timezone from public.households where id = instance_row.household_id;

  insert into public.completion_records (household_id, instance_id, completed_by, note)
  values (instance_row.household_id, instance_row.id, (select auth.uid()), nullif(trim(p_note), ''))
  returning id into completion_id;

  update public.task_instances set status = 'completed' where id = instance_row.id;

  if template_row.type = 'recurring' and template_row.active then
    next_date := public.next_scheduled_date(
      instance_row.scheduled_date,
      now(),
      household_timezone,
      template_row.recurrence_rule
    );
    insert into public.task_instances (
      household_id, template_id, scheduled_date, assignee_profile_id, generated_from_completion_id
    ) values (
      instance_row.household_id, instance_row.template_id, next_date,
      template_row.assignee_profile_id, completion_id
    ) on conflict (template_id, scheduled_date) do nothing;
  end if;
  return completion_id;
end;
$$;

create or replace function public.undo_task_completion(p_instance_id uuid)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  instance_row public.task_instances%rowtype;
  completion_id uuid;
begin
  select * into instance_row from public.task_instances where id = p_instance_id for update;
  if instance_row.id is null or not public.is_household_member(instance_row.household_id) then
    raise exception 'Access denied';
  end if;

  select id into completion_id from public.completion_records
  where instance_id = p_instance_id and is_voided = false
  order by completed_at desc limit 1 for update;

  if completion_id is not null then
    perform id from public.task_instances where generated_from_completion_id=completion_id for update;
    if exists (select 1 from public.task_instances
      where generated_from_completion_id=completion_id and status <> 'pending') then
      raise exception '只能撤销最近一次完成，较早的记录可以修改时间';
    end if;
    delete from public.task_instances
    where generated_from_completion_id = completion_id and status = 'pending';
    update public.completion_records
    set is_voided = true, voided_at = now(), voided_by = (select auth.uid())
    where id = completion_id;
  end if;
  update public.task_instances set status = 'pending' where id = p_instance_id;
end;
$$;

-- Explicit backfill. A null instance creates an independent one-off, never a name match.
create or replace function public.record_done(
  p_household_id uuid, p_instance_id uuid, p_title text, p_category text,
  p_completed_at timestamptz, p_note text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  item public.task_instances%rowtype;
  plan public.task_templates%rowtype;
  zone_name text;
  done_id uuid;
  done_day date;
  next_day date;
begin
  select timezone into strict zone_name from public.households where id = p_household_id;
  if p_completed_at is null or p_completed_at > now() + interval '5 minutes' then
    raise exception '请选择有效的完成时间';
  end if;
  done_day := (p_completed_at at time zone zone_name)::date;
  if p_instance_id is null then
    insert into public.task_templates(household_id,type,one_off_timing,title,category,assignee_mode,created_by)
      values(p_household_id,'one_off','deadline',trim(p_title),p_category,'shared',auth.uid()) returning * into plan;
    insert into public.task_instances(household_id,template_id,scheduled_date)
      values(p_household_id,plan.id,done_day) returning * into item;
  else
    select * into item from public.task_instances
      where id = p_instance_id and household_id = p_household_id and status = 'pending' for update;
    if not found then raise exception '该待办已更新，请重新选择'; end if;
    select * into strict plan from public.task_templates where id = item.template_id for update;
    if not plan.active then raise exception '请先恢复这项家务'; end if;
  end if;
  if plan.type = 'recurring' then
    if exists (select 1 from public.completion_records c join public.task_instances i on i.id=c.instance_id
      where i.template_id=plan.id and not c.is_voided and c.completed_at >= p_completed_at) then
      raise exception '补记时间需晚于上次完成时间';
    end if;
    next_day := public.next_scheduled_date(item.scheduled_date,p_completed_at,zone_name,plan.recurrence_rule);
  end if;
  insert into public.completion_records(household_id,instance_id,completed_by,completed_at,note)
    values(p_household_id,item.id,auth.uid(),p_completed_at,nullif(trim(p_note),'')) returning id into done_id;
  -- A backdated completion can put the next occurrence on the original due date.
  update public.task_instances set status='completed',
    scheduled_date=case when next_day=item.scheduled_date then done_day else scheduled_date end
    where id=item.id;
  if next_day is not null then
    insert into public.task_instances(household_id,template_id,scheduled_date,assignee_profile_id,generated_from_completion_id)
      values(p_household_id,plan.id,next_day,plan.assignee_profile_id,done_id);
  end if;
  return done_id;
end;
$$;

create or replace function public.manage_schedule(
  p_instance_id uuid, p_action text, p_expected_date date, p_date date
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  item public.task_instances%rowtype;
  plan public.task_templates%rowtype;
  new_date date;
begin
  select * into item from public.task_instances where id=p_instance_id and status='pending'
    and scheduled_date=p_expected_date for update;
  if not found then raise exception '安排已变化，请刷新重试'; end if;
  select * into strict plan from public.task_templates where id=item.template_id and type='recurring' for update;
  new_date := item.scheduled_date;
  if p_action='skip' and plan.active then
    new_date := public.next_scheduled_date(item.scheduled_date, item.scheduled_date::timestamp at time zone 'UTC','UTC',plan.recurrence_rule);
    if new_date is distinct from p_date then raise exception '周期已变化，请刷新重试'; end if;
  elsif p_action='resume' and not plan.active and p_date is not null then
    new_date := p_date;
    update public.task_templates set active=true, archived_at=null where id=plan.id;
  elsif (p_action='pause' and plan.active) or p_action='archive' then
    update public.task_templates set active=false, archived_at=case when p_action='archive' then now() end where id=plan.id;
  else
    raise exception '安排已变化，请刷新重试';
  end if;
  -- Also notify both devices through the existing task_instances subscription.
  update public.task_instances set scheduled_date=new_date where id=item.id;
end;
$$;

create or replace function public.edit_household_task(
  p_instance_id uuid, p_title text, p_category text, p_type text, p_one_off_timing text,
  p_assignee_mode text, p_assignee_profile_id uuid, p_scheduled_date date,
  p_recurrence_rule jsonb, p_completed_at timestamptz
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform public.update_household_task(p_instance_id,p_title,p_type,p_one_off_timing,
    p_assignee_mode,p_assignee_profile_id,p_scheduled_date,p_recurrence_rule,p_completed_at);
  update public.task_templates set category=p_category
    where id=(select template_id from public.task_instances where id=p_instance_id);
end;
$$;

grant execute on function public.record_done(uuid,uuid,text,text,timestamptz,text) to authenticated;
grant execute on function public.manage_schedule(uuid,text,date,date) to authenticated;
grant execute on function public.edit_household_task(uuid,text,text,text,text,text,uuid,date,jsonb,timestamptz) to authenticated;
commit;
