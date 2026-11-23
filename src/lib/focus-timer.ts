// Timestamp-based timers: state survives reloads/tab switches without drift.
export type Clock = { startedAt: number | null; accumulatedMs: number };
export const idle = (): Clock => ({ startedAt: null, accumulatedMs: 0 });
export const elapsed = (c: Clock, now: number) => c.accumulatedMs + (c.startedAt != null ? now - c.startedAt : 0);
export const start = (c: Clock, now: number): Clock => (c.startedAt != null ? c : { ...c, startedAt: now });
export const pause = (c: Clock, now: number): Clock =>
  c.startedAt != null ? { startedAt: null, accumulatedMs: elapsed(c, now) } : c;

export type FocusSession = {
  task: { id: string; task_id: string; title: string; priority: string; scheduled_date: string | null; projected: boolean };
  durationMs: number;
  clock: Clock;
};
export const remaining = (s: FocusSession, now: number) => s.durationMs - elapsed(s.clock, now);
export const addMinutes = (s: FocusSession, m: number): FocusSession => ({ ...s, durationMs: s.durationMs + m * 60_000 });
/** calm > 20% left; urgent ≤ 20%; final ≤ 60 s; over ≤ 0. */
export function urgency(s: FocusSession, now: number) {
  const r = remaining(s, now);
  if (r <= 0) return "over" as const;
  if (r <= 60_000) return "final" as const;
  if (r <= s.durationMs * 0.2) return "urgent" as const;
  return "calm" as const;
}
export function fmt(ms: number, hours = true) {
  const t = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return (ms < 0 ? "+" : "") + (hours || h ? `${p(h)}:` : "") + `${p(m)}:${p(s)}`;
}
