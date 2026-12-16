import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";

test("builds a GitHub Pages-ready Home Together application", async () => {
  const [html, assets] = await Promise.all([
    readFile(new URL("../gh-pages/index.html", import.meta.url), "utf8"),
    readdir(new URL("../gh-pages/assets/", import.meta.url)),
  ]);

  assert.match(html, /<title>本周 · Home Together<\/title>/i);
  assert.match(html, /manifest\.webmanifest/);
  assert.match(html, /apple-touch-icon\.png/);
  assert.ok(assets.some((name) => /^index-.*\.js$/.test(name)));
  assert.ok(assets.some((name) => /^index-.*\.css$/.test(name)));
  await access(new URL("../gh-pages/.nojekyll", import.meta.url));
});

test("ships a subpath-safe installable PWA and Supabase security baseline", async () => {
  const [manifestText, serviceWorker, schema, householdMigration, inviteMigration, taskMutationMigration, oneOffTimingMigration, completionTimeMigration, recurrenceAnchorMigration, eventMigration, shoppingRemovalMigration, app, styles, tasks, workflow, pagesConfig, packageJson] = await Promise.all([
    readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
    readFile(new URL("../supabase/schema.sql", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/202608160001_password_auth_single_household.sql", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/202608160002_fix_invite_code_generation.sql", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/202608160003_task_edit_delete.sql", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/202608170001_one_off_task_timing.sql", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/202608180001_edit_completion_time.sql", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/202609110001_anchor_recurrence_to_completion.sql", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/202609120001_household_events_timeline.sql", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/202609210001_remove_shopping_lists.sql", import.meta.url), "utf8"),
    readFile(new URL("../app/HomeTogetherApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../lib/supabase/tasks.ts", import.meta.url), "utf8"),
    readFile(new URL("../.github/workflows/deploy-pages.yml", import.meta.url), "utf8"),
    readFile(new URL("../vite.pages.config.ts", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  const manifest = JSON.parse(manifestText);

  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "./");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));
  assert.match(serviceWorker, /self\.registration\.scope/);
  assert.doesNotMatch(serviceWorker, /caches\.match\("\/"\)/);
  assert.match(workflow, /actions\/deploy-pages@v4/);
  assert.match(workflow, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  assert.match(pagesConfig, /GITHUB_REPOSITORY/);
  assert.match(packageJson, /@supabase\/supabase-js/);
  assert.match(app, /signInWithPassword/);
  assert.match(app, /auth\.signUp/);
  assert.doesNotMatch(app, /signInWithOtp/);
  assert.match(schema, /enable row level security/);
  assert.match(schema, /household_members_one_household_per_profile/);
  assert.match(householdMigration, /create unique index if not exists household_members_one_household_per_profile/);
  assert.match(householdMigration, /每个账号只能属于一个家庭/);
  assert.match(inviteMigration, /pg_catalog\.gen_random_uuid/);
  assert.doesNotMatch(inviteMigration, /encode\(gen_random_bytes/);
  assert.match(tasks, /completion_records!completion_records_instance_id_fkey/);
  assert.match(app, /right\.id === currentUserId/);
  assert.doesNotMatch(app, /<option>Nicole<\/option><option>伴侣<\/option>/);
  assert.match(tasks, /table: "household_members"/);
  assert.match(tasks, /edit_household_task/);
  assert.match(tasks, /delete_household_task/);
  assert.match(taskMutationMigration, /create or replace function public\.update_household_task/);
  assert.match(taskMutationMigration, /create or replace function public\.delete_household_task/);
  assert.match(schema, /one_off_timing in \('week', 'deadline'\)/);
  assert.match(oneOffTimingMigration, /add column if not exists one_off_timing/);
  assert.match(oneOffTimingMigration, /set one_off_timing = 'deadline'/);
  assert.match(oneOffTimingMigration, /一次性家务必须选择按周完成或截止日期/);
  assert.match(completionTimeMigration, /p_completed_at timestamptz/);
  assert.match(completionTimeMigration, /set completed_at = p_completed_at/);
  assert.match(completionTimeMigration, /next_scheduled_date/);
  assert.match(tasks, /one_off_timing/);
  assert.match(app, /已逾期/);
  assert.match(app, /本周内完成/);
  assert.match(app, /本周其余/);
  assert.match(app, /task\.status === "pending" && taskWindowEnd\(task\) <= visibleWeekEnd/);
  assert.match(app, /已完成 · /);
  assert.match(app, /taskWindowEnd\(left\)\.localeCompare\(taskWindowEnd\(right\)\)/);
  assert.match(app, /修改完成时间/);
  assert.match(app, /switchWeek\(weekOffset - 1\)/);
  assert.match(app, /switchWeek\(weekOffset \+ 1\)/);
  assert.match(app, /id: "timeline", label: "时间轴"/);
  assert.doesNotMatch(app, /id: "calendar"/);
  assert.match(app, /function TimelineView/);
  assert.match(app, /task\.type === "one_off" && task\.status !== "completed"/);
  assert.match(app, /task\.type === "one_off" && task\.status === "completed"/);
  assert.match(app, /function RecurringTasksView/);
  assert.doesNotMatch(app, /function AllTasksView/);
  assert.doesNotMatch(app, /function CalendarView/);
  assert.match(app, /lockType=\{taskEditorMode !== "all"\}/);
  assert.match(app, /按周完成/);
  assert.match(app, /截止日期/);
  assert.match(app, /实际完成时间/);
  assert.match(app, /home-together-logo\.png/);
  assert.match(styles, /\.brand-mark img/);
  assert.match(tasks, /p_completed_at/);
  assert.match(app, /useOverlayScrollLock/);
  assert.match(styles, /overscroll-behavior: none/);
  assert.match(styles, /height: 100dvh/);
  assert.match(styles, /input\[type="datetime-local"\]/);
  assert.match(app, /native-date-control/);
  assert.match(styles, /\.native-date-control/);
  assert.match(styles, /inline-size: 100% !important/);
  assert.match(styles, /-webkit-appearance: none/);
  assert.match(styles, /min-inline-size: 0/);
  assert.match(styles, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(styles, /max-width: 100dvw/);
  assert.doesNotMatch(app, /id: "shopping"/);
  assert.doesNotMatch(app, /买菜单/);
  assert.doesNotMatch(styles, /\.shopping-/);
  assert.doesNotMatch(schema, /shopping_lists|shopping_items|seed_default_shopping_lists/);
  assert.match(styles, /grid-template-columns: repeat\(3, 1fr\)/);
  assert.match(shoppingRemovalMigration, /drop trigger if exists households_seed_default_shopping_lists/);
  assert.match(shoppingRemovalMigration, /alter publication supabase_realtime drop table public\.shopping_items/);
  assert.match(shoppingRemovalMigration, /drop function if exists public\.seed_default_shopping_lists\(\)/);
  assert.match(shoppingRemovalMigration, /drop table if exists public\.shopping_items/);
  assert.match(shoppingRemovalMigration, /drop table if exists public\.shopping_lists/);
  assert.doesNotMatch(app, /id: "settings"/);
  assert.match(tasks, /completionHistory/);
  assert.match(tasks, /historyByTemplate/);
  assert.match(app, /recurringByTemplate/);
  assert.match(app, /left\.dueDate\.localeCompare\(right\.dueDate\)/);
  assert.match(app, /家庭事项/);
  assert.match(app, /defaultFamilyEventTitle/);
  assert.match(app, /已按发生日期生成默认家事日记标题/);
  assert.match(styles, /\.event-entry\.family \.timeline-card/);
  assert.match(app, /居住环境/);
  assert.match(app, /财务事项/);
  assert.match(app, /维修维护/);
  assert.match(app, /家庭里程碑/);
  assert.match(app, /记录到时间轴/);
  assert.match(styles, /\.timeline-list/);
  assert.match(app, /timelinePageCount/);
  assert.match(app, /activeTimelinePage \* 10/);
  assert.match(app, /timelineMonthGroups/);
  assert.match(app, /全部月份/);
  assert.match(app, /上一页/);
  assert.match(app, /下一页/);
  assert.match(styles, /\.timeline-month-divider/);
  assert.match(styles, /\.timeline-month-filter/);
  assert.match(styles, /\.timeline-page-nav/);
  assert.match(styles, /\.event-type-picker/);
  assert.match(schema, /create table if not exists public\.household_events/);
  assert.match(schema, /Members manage household events/);
  assert.match(eventMigration, /create table if not exists public\.household_events/);
  assert.match(eventMigration, /'family', 'environment', 'finance', 'maintenance', 'milestone'/);
  assert.match(eventMigration, /enable row level security/);
  assert.match(eventMigration, /supabase_realtime add table public\.household_events/);
  assert.match(tasks, /createHouseholdEventRecord/);
  assert.match(tasks, /deleteHouseholdEventRecord/);
  assert.match(tasks, /table: "household_events"/);
  assert.match(app, /history\.slice\(currentHistoryPage \* 5, currentHistoryPage \* 5 \+ 5\)/);
  assert.match(app, /taskDisplayDate\(task\)/);
  assert.match(recurrenceAnchorMigration, /anchor_date := \(p_completed_at at time zone p_timezone\)::date/);
  assert.match(recurrenceAnchorMigration, /update public\.task_instances/);
  assert.doesNotMatch(recurrenceAnchorMigration, /keep_schedule/);
  assert.match(schema, /create or replace function public\.complete_task/);
  assert.match(schema, /create or replace function public\.undo_task_completion/);
  await Promise.all([
    access(new URL("../public/icon-192.png", import.meta.url)),
    access(new URL("../public/icon-512.png", import.meta.url)),
    access(new URL("../public/og.png", import.meta.url)),
  ]);
});

test("computes backfill and skip previews with month-end clamping", async () => {
  const { nextOccurrence } = await import("../lib/chores.ts");
  assert.equal(nextOccurrence("2026-12-15", {kind:"interval_days",interval:14}), "2026-12-29");
  assert.equal(nextOccurrence("2026-12-31", {kind:"weekly",interval:2}), "2027-01-14");
  assert.equal(nextOccurrence("2024-01-31", {kind:"monthly",interval:1}), "2024-02-29");
  assert.equal(nextOccurrence("2026-01-31", {kind:"monthly",interval:1}), "2026-02-28");
});

test("loads later records even under a server-imposed page cap", async () => {
  const { readPages } = await import("../lib/chores.ts");
  const rows = Array.from({length: 1234}, (_, id) => id);
  const actual = await readPages(async (start, end) => ({
    data: rows.slice(start, Math.min(start + 200, end + 1)), count: rows.length, error: null,
  }));
  assert.deepEqual(actual, rows);
  await assert.rejects(readPages(async () => ({error: new Error("offline")})), /offline/);
});
