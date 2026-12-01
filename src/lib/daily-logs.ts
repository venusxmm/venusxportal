import type { WorkArea } from "@/lib/me";

export type MetricKey =
  | "reddit_posts"
  | "subscribers"
  | "revenue_usd"
  | "sales"
  | "content_pieces"
  | "outreach_contacts"
  | "other";

export const METRIC_LABEL: Record<MetricKey, string> = {
  reddit_posts: "Reddit posts published",
  subscribers: "Subscribers acquired",
  revenue_usd: "Revenue attributed (USD, gross)",
  sales: "Sales / conversions",
  content_pieces: "Content pieces produced",
  outreach_contacts: "Outreach contacts",
  other: "Other measurable result",
};

const BY_AREA: Partial<Record<WorkArea, MetricKey[]>> = {
  marketing: ["reddit_posts", "subscribers", "content_pieces"],
  sharing: ["reddit_posts"],
  chatting: ["subscribers", "sales", "revenue_usd"],
  creator_management: ["content_pieces", "outreach_contacts"],
  creator_manager: ["content_pieces", "outreach_contacts"],
};

/** Metrics shown for a person: only those relevant to their areas; Executives see all. Always ends with "other". */
export function metricsFor(areas: WorkArea[], isExec: boolean): MetricKey[] {
  if (isExec) return Object.keys(METRIC_LABEL) as MetricKey[];
  const set = new Set<MetricKey>();
  for (const a of areas) for (const m of BY_AREA[a] ?? []) set.add(m);
  set.add("other");
  return (Object.keys(METRIC_LABEL) as MetricKey[]).filter((k) => set.has(k));
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a YYYY-MM-DD date. */
export function isoWeekday(date: string): number {
  const d = new Date(date + "T12:00:00Z").getUTCDay();
  return d === 0 ? 7 : d;
}

export type LogStatus = "submitted" | "draft" | "missing" | "not_expected";

export function logStatus(
  log: { status: string } | null | undefined,
  weekdays: number[],
  date: string,
): LogStatus {
  if (log?.status === "submitted") return "submitted";
  if (log?.status === "draft") return "draft";
  return weekdays.includes(isoWeekday(date)) ? "missing" : "not_expected";
}

/** Dates from `to` back `days` days (inclusive), newest first. */
export function recentDates(to: string, days: number): string[] {
  const base = new Date(to + "T12:00:00Z").getTime();
  return Array.from({ length: days }, (_, i) =>
    new Date(base - i * 86_400_000).toISOString().slice(0, 10),
  );
}

/** Parse numeric metric inputs; blanks are dropped, invalid/negative values rejected. */
export function cleanMetrics(input: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(input)) {
    const v = raw.trim();
    if (!v) continue;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${METRIC_LABEL[k as MetricKey] ?? k} must be a positive number`);
    out[k] = n;
  }
  return out;
}

export function sumMetrics(logs: { metrics: unknown }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of logs) {
    const m = (l.metrics ?? {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(m)) if (typeof v === "number") out[k] = (out[k] ?? 0) + v;
  }
  return out;
}
