export type ScheduleState = "active" | "paused" | "archived";

export function addDays(value: string, amount: number) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

// Use the completion day for backfill or the due date for a skip. Clamp month ends like Postgres.
export function nextOccurrence(due: string, rule?: Record<string, unknown> | null) {
  const count = Math.max(1, Number(rule?.interval) || 1);
  if (rule?.kind !== "monthly") return addDays(due, rule?.kind === "weekly" ? count * 7 : count);
  const date = new Date(due + "T12:00:00Z");
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + count + 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

export const categories: Record<string, string> = {
  home: "日常", cleaning: "清洁", laundry: "洗护", kitchen: "厨房", bedroom: "卧室",
  repair: "维护", car: "汽车", plants: "园艺", pet: "宠物", admin: "事务",
};

export type ScheduleAction = "pause" | "resume" | "archive" | "skip";

// Follow the actual number returned, even if the server caps pages below our limit.
export async function readPages<T>(load: (start: number, end: number) =>
  PromiseLike<{data: T[] | null; error: unknown; count: number | null}>) {
  const rows: T[] = [];
  while (true) {
    const {data, error, count} = await load(rows.length, rows.length + 499);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
    if (count !== null && rows.length >= count) return rows;
  }
}
