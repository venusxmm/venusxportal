import { useI18n } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AREA_LABEL, useMe, type Me, type WorkArea } from "@/lib/me";
import { agencyDate, type Execution } from "@/lib/task-executions";
import {
  METRIC_LABEL,
  cleanMetrics,
  logStatus,
  metricsFor,
  recentDates,
  sumMetrics,
  type LogStatus,
  type MetricKey,
} from "@/lib/daily-logs";
import { elapsed, fmt, idle, type Clock } from "@/lib/focus-timer";
import { timerKey, useStored } from "@/components/focus-store";
import { EmptyState, ErrorNote, Loading, PageHeader, Stat } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import type { Database } from "@/integrations/supabase/types";

type Log = Database["public"]["Tables"]["daily_logs"]["Row"];

export const Route = createFileRoute("/_authenticated/daily-logs")({
  head: () => ({
    meta: [
      { title: "Daily Logs — VenusX Portal" },
      { name: "description", content: "Submit your daily work report and review team logs." },
      { property: "og:title", content: "Daily Logs — VenusX Portal" },
      { property: "og:description", content: "Submit your daily work report and review team logs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DailyLogsPage,
});

const STATUS_TEXT: Record<LogStatus, string> = {
  submitted: "Submitted",
  draft: "Draft",
  missing: "Missing",
  not_expected: "Not expected",
};
const STATUS_CLASS: Record<LogStatus, string> = {
  submitted: "border-success/40 text-success",
  draft: "border-gold/50 text-gold",
  missing: "border-destructive/50 text-destructive",
  not_expected: "text-muted-foreground",
};
function LogStatusPill({ s }: { s: LogStatus }) {
  return <Badge variant="outline" className={STATUS_CLASS[s]}>{STATUS_TEXT[s]}</Badge>;
}

const selectCls = "h-10 rounded-md border bg-background px-3 text-sm";

function DailyLogsPage() {
  const { t: tr } = useI18n();
  const { data: me } = useMe();
  const [tab, setTab] = useState<"mine" | "team">("mine");
  if (!me) return <Loading />;
  if (!me.isStaff)
    return <EmptyState title={tr("Daily Logs are for the agency team")} body={tr("Your workspace lives in Mi Portal.")} />;
  return (
    <div>
      <PageHeader
        title={tr("Daily Logs")}
        subtitle={tr("What you did, what's blocked and what's next — about one minute.")}
        actions={
          me.isExec ? (
            <div className="flex gap-1">
              <Button variant={tab === "mine" ? "default" : "outline"} onClick={() => setTab("mine")}>{tr("My log")}</Button>
              <Button variant={tab === "team" ? "default" : "outline"} onClick={() => setTab("team")}>{tr("Team")}</Button>
            </div>
          ) : undefined
        }
      />
      {tab === "team" && me.isExec ? <TeamView /> : <MyLog me={me} />}
    </div>
  );
}

function useCreators() {
  return useQuery({
    queryKey: ["creators", "options"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("creators")
        .select("id,stage_name")
        .is("archived_at", null)
        .order("stage_name");
      if (error) throw error;
      return data;
    },
  });
}

const EMPTY = { work_completed: "", accomplishments: "", blockers: "", next_priorities: "", creator_id: "", area: "" };

function MyLog({ me }: { me: Me }) {
  const { t: tr } = useI18n();
  const qc = useQueryClient();
  const today = agencyDate();
  const [date, setDate] = useState(today);
  const dates = recentDates(today, 8);
  const creators = useCreators();
  const [clock] = useStored<Clock>(timerKey(me.id), idle());

  const log = useQuery({
    queryKey: ["daily_logs", "mine", me.id, date],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("daily_logs")
        .select("*, daily_log_tasks(execution_id)")
        .eq("user_id", me.id)
        .eq("log_date", date)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const done = useQuery({
    queryKey: ["tasks", "agenda", date, me.id, "daily-log"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("task_agenda", { _date: date });
      if (error) throw error;
      return (data as unknown as Execution[]).filter(
        (t) => t.owner_id === me.id && t.status === "done" && !t.archived_at && !t.projected,
      );
    },
  });
  const history = useQuery({
    queryKey: ["daily_logs", "mine", me.id, "history"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("daily_logs")
        .select("*")
        .eq("user_id", me.id)
        .order("log_date", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data;
    },
  });

  const [f, setF] = useState(EMPTY);
  const [metrics, setMetrics] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [focusSec, setFocusSec] = useState<number | null>(null);

  useEffect(() => {
    if (log.isLoading) return;
    const l = log.data;
    setF({
      work_completed: l?.work_completed ?? "",
      accomplishments: l?.accomplishments ?? "",
      blockers: l?.blockers ?? "",
      next_priorities: l?.next_priorities ?? "",
      creator_id: l?.creator_id ?? "",
      area: l?.area ?? "",
    });
    const m = (l?.metrics ?? {}) as Record<string, number>;
    setMetrics(Object.fromEntries(Object.entries(m).map(([k, v]) => [k, String(v)])));
    setPicked(new Set((l?.daily_log_tasks ?? []).map((x) => x.execution_id)));
    setFocusSec(l?.focus_seconds_device ?? null);
  }, [log.data, log.isLoading, date]);

  const save = useMutation({
    mutationFn: async (submit: boolean) => {
      const { error } = await supabase.rpc("save_daily_log", {
        _date: date,
        _submit: submit,
        _execution_ids: [...picked],
        _fields: { ...f, metrics: cleanMetrics(metrics), focus_seconds_device: focusSec },
      });
      if (error) throw error;
      return submit;
    },
    onSuccess: (submit) => {
      toast.success(submit ? (log.data?.status === "submitted" ? tr("Log corrected.") : tr("Log submitted.")) : "Draft saved.");
      qc.invalidateQueries({ queryKey: ["daily_logs"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const status = logStatus(log.data, [1, 2, 3, 4, 5, 6, 7], date);
  const keys = metricsFor(me.areas, me.isExec);
  const deviceTimer = Math.floor(elapsed(clock, Date.now()) / 1000);
  const areas: WorkArea[] = me.isExec ? (Object.keys(AREA_LABEL) as WorkArea[]).filter((a) => a !== "sharing" && a !== "creator_manager") : me.areas;

  if (log.error) return <ErrorNote error={log.error} retry={() => void log.refetch()} />;
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(true);
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <select aria-label={tr("Log date")} className={selectCls} value={date} onChange={(e) => setDate(e.target.value)}>
            {dates.map((d) => (
              <option key={d} value={d}>{d === today ? `Today · ${d}` : d}</option>
            ))}
          </select>
          {log.data ? <LogStatusPill s={status} /> : <Badge variant="outline">{tr("Not started")}</Badge>}
          {log.data?.edited_at && (
            <span className="text-xs text-muted-foreground">edited {new Date(log.data.edited_at).toLocaleString()}</span>
          )}
          <span className="text-xs text-muted-foreground">{me.name} · {me.roles.join(", ")}</span>
        </div>

        {(
          [
            ["work_completed", "Work completed"],
            ["accomplishments", "Main accomplishments"],
            ["blockers", "Problems or blockers"],
            ["next_priorities", "Priorities for the next working day"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block">
            <span className="text-xs uppercase tracking-widest text-muted-foreground">{label}</span>
            <Textarea className="mt-1" rows={k === "work_completed" ? 3 : 2} maxLength={4000} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </label>
        ))}

        <div className="grid gap-3 sm:grid-cols-2">
          <select aria-label={tr("Creator")} className={selectCls} value={f.creator_id} onChange={(e) => setF({ ...f, creator_id: e.target.value })}>
            <option value="">{tr("No specific creator")}</option>
            {(creators.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.stage_name}</option>)}
          </select>
          <select aria-label={tr("Area")} className={selectCls} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })}>
            <option value="">{tr("No specific area")}</option>
            {areas.map((a) => <option key={a} value={a}>{AREA_LABEL[a]}</option>)}
          </select>
        </div>

        <section>
          <h2 className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">
            {tr("Completed tasks")} <span className="normal-case tracking-normal text-success">· verified from Tasks</span>
          </h2>
          {done.isLoading ? <Loading /> : (done.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr("No tasks completed on this date.")}</p>
          ) : (
            <ul className="space-y-2">
              {done.data!.map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    id={`t-${t.id}`}
                    checked={picked.has(t.id)}
                    onCheckedChange={(v) => {
                      const n = new Set(picked);
                      if (v) n.add(t.id); else n.delete(t.id);
                      setPicked(n);
                    }}
                  />
                  <label htmlFor={`t-${t.id}`}>{t.title}</label>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">
            {tr("Results")} <span className="normal-case tracking-normal">· self-reported, optional</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {keys.map((k: MetricKey) => (
              <label key={k} className="block text-sm">
                <span className="text-muted-foreground">{METRIC_LABEL[k]}</span>
                <Input className="mt-1" inputMode="decimal" type="number" min={0} step="any" value={metrics[k] ?? ""} onChange={(e) => setMetrics({ ...metrics, [k]: e.target.value })} />
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-md border p-3 text-sm">
          <p className="text-muted-foreground">
            {tr("Timer on this device:")} <b className="text-foreground">{fmt(deviceTimer * 1000)}</b>. Self-reported focus time — not counted as hours worked.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setFocusSec(Math.min(deviceTimer, 86400))}>{tr("Use timer")}</Button>
            {focusSec != null && (
              <>
                <span>Recorded: {fmt(focusSec * 1000)}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setFocusSec(null)}>{tr("Clear")}</Button>
              </>
            )}
          </div>
        </section>

        <div className="flex flex-wrap gap-2">
          {log.data?.status !== "submitted" && (
            <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate(false)}>{tr("Save draft")}</Button>
          )}
          <Button disabled={save.isPending}>{log.data?.status === "submitted" ? tr("Save correction") : tr("Submit log")}</Button>
        </div>
      </form>

      <aside>
        <h2 className="mb-3 text-xs uppercase tracking-widest text-muted-foreground">{tr("My history")}</h2>
        {(history.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{tr("No logs yet.")}</p>
        ) : (
          <ul className="space-y-1">
            {history.data!.map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => setDate(l.log_date)} className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent">
                  <span>{l.log_date}</span>
                  <LogStatusPill s={l.status === "submitted" ? "submitted" : "draft"} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

type Member = { user_id: string; name: string | null; roles: string[]; areas: WorkArea[]; weekdays: number[] };

function TeamView() {
  const { t: tr } = useI18n();
  const qc = useQueryClient();
  const today = agencyDate();
  const [day, setDay] = useState(today);
  const [range, setRange] = useState(14);
  const [person, setPerson] = useState("");
  const [area, setArea] = useState("");
  const [creator, setCreator] = useState("");
  const [role, setRole] = useState("");
  const creators = useCreators();
  const from = recentDates(today, range).at(-1)!;

  const team = useQuery({
    queryKey: ["daily_logs", "team-members"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("daily_log_team");
      if (error) throw error;
      return data as unknown as Member[];
    },
  });
  const logs = useQuery({
    queryKey: ["daily_logs", "team", from, today],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("daily_logs")
        .select("*, daily_log_tasks(execution_id)")
        .gte("log_date", from)
        .lte("log_date", today)
        .order("log_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const resolve = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("resolve_daily_log_blocker", { _id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(tr("Blocker marked resolved."));
      qc.invalidateQueries({ queryKey: ["daily_logs"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const setDays = useMutation({
    mutationFn: async ({ user_id, weekdays }: { user_id: string; weekdays: number[] }) => {
      const { error } = await supabase.from("work_schedules").upsert({ user_id, weekdays, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["daily_logs", "team-members"] }),
    onError: (e) => toast.error((e as Error).message),
  });

  const members = (team.data ?? []).filter(
    (m) => (!person || m.user_id === person) && (!area || m.areas.includes(area as WorkArea)) && (!role || m.roles.includes(role)),
  );
  const ids = new Set(members.map((m) => m.user_id));
  const filtered = useMemo(
    () => (logs.data ?? []).filter((l) => ids.has(l.user_id) && (!creator || l.creator_id === creator) && (!area || !l.area || l.area === area)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logs.data, person, area, creator, role, team.data],
  );
  const name = (id: string) => team.data?.find((m) => m.user_id === id)?.name ?? "Unknown";
  const byKey = new Map(filtered.map((l) => [`${l.user_id}:${l.log_date}`, l]));
  const submitted = filtered.filter((l) => l.status === "submitted");
  const totals = sumMetrics(submitted);
  const blockers = filtered.filter((l) => l.blockers && !l.blocker_resolved_at);
  const dayRows = members.map((m) => ({ m, l: byKey.get(`${m.user_id}:${day}`), s: logStatus(byKey.get(`${m.user_id}:${day}`), m.weekdays, day) }));
  const expected = dayRows.filter((r) => r.s !== "not_expected").length;
  const trend = recentDates(today, range).reverse().map((d) => ({
    d,
    n: submitted.filter((l) => l.log_date === d).length,
  }));
  const max = Math.max(1, ...trend.map((t) => t.n));
  const linked = submitted.reduce((s, l) => s + (l.daily_log_tasks?.length ?? 0), 0);

  if (team.isLoading || logs.isLoading) return <Loading />;
  if (team.error || logs.error) return <ErrorNote error={team.error ?? logs.error} />;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2">
        <select aria-label={tr("Day")} className={selectCls} value={day} onChange={(e) => setDay(e.target.value)}>
          {recentDates(today, range).map((d) => <option key={d} value={d}>{d === today ? `Today · ${d}` : d}</option>)}
        </select>
        <select aria-label={tr("Range")} className={selectCls} value={range} onChange={(e) => setRange(Number(e.target.value))}>
          {[7, 14, 30, 60].map((n) => <option key={n} value={n}>Last {n} days</option>)}
        </select>
        <select aria-label={tr("Person")} className={selectCls} value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">{tr("Everyone")}</option>
          {(team.data ?? []).map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}
        </select>
        <select aria-label={tr("Role")} className={selectCls} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">{tr("All roles")}</option>
          <option value="executive">{tr("Executive")}</option>
          <option value="employee">{tr("Employee")}</option>
        </select>
        <select aria-label={tr("Area")} className={selectCls} value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">{tr("All areas")}</option>
          {(["creator_management", "marketing", "chatting", "operations", "admin"] as WorkArea[]).map((a) => <option key={a} value={a}>{AREA_LABEL[a]}</option>)}
        </select>
        <select aria-label={tr("Creator")} className={selectCls} value={creator} onChange={(e) => setCreator(e.target.value)}>
          <option value="">{tr("All creators")}</option>
          {(creators.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.stage_name}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={`Submitted · ${day}`} value={`${dayRows.filter((r) => r.s === "submitted").length} / ${expected}`} hint={tr("of expected")} />
        <Stat label={tr("Open blockers")} value={blockers.length} />
        <Stat label={`Logs · ${range} days`} value={submitted.length} />
        <Stat label={tr("Linked tasks")} value={linked} hint={tr("verified from Tasks")} />
      </div>

      <section>
        <h2 className="mb-3 text-sm uppercase tracking-widest text-muted-foreground">Team · {day}</h2>
        <div className="divide-y rounded-lg border">
          {dayRows.map(({ m, l, s }) => (
            <div key={m.user_id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
              <button type="button" className="min-w-32 text-left font-medium hover:text-gold" onClick={() => setPerson(person === m.user_id ? "" : m.user_id)}>{m.name}</button>
              <LogStatusPill s={s} />
              <span className="flex-1 truncate text-muted-foreground">{l?.work_completed ?? ""}</span>
              <div className="flex gap-0.5" aria-label={tr("Working days")}>
                {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => {
                  const on = m.weekdays.includes(i + 1);
                  return (
                    <button
                      key={i}
                      type="button"
                      title={tr("Toggle expected working day")}
                      className={`h-6 w-6 rounded text-[10px] ${on ? "bg-gold text-primary-foreground" : "border text-muted-foreground"}`}
                      onClick={() => setDays.mutate({ user_id: m.user_id, weekdays: on ? m.weekdays.filter((w) => w !== i + 1) : [...m.weekdays, i + 1].sort() })}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm uppercase tracking-widest text-muted-foreground">{tr("Submissions trend")}</h2>
        <div className="flex h-20 items-end gap-1">
          {trend.map((t) => (
            <div key={t.d} title={`${t.d}: ${t.n}`} className="flex-1 rounded-t bg-gold/70" style={{ height: `${(t.n / max) * 100}%`, minHeight: 2 }} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm uppercase tracking-widest text-muted-foreground">{tr("Open blockers")}</h2>
        {blockers.length === 0 ? <p className="text-sm text-muted-foreground">{tr("No open blockers.")}</p> : (
          <ul className="space-y-2">
            {blockers.map((l) => (
              <li key={l.id} className="flex flex-wrap items-start gap-3 rounded-md border p-3 text-sm">
                <span className="font-medium">{name(l.user_id)}</span>
                <span className="text-muted-foreground">{l.log_date}</span>
                <span className="flex-1 whitespace-pre-wrap">{l.blockers}</span>
                <Button size="sm" variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate(l.id)}>{tr("Resolved")}</Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm uppercase tracking-widest text-muted-foreground">Self-reported results · {range} days</h2>
        {Object.keys(totals).length === 0 ? <p className="text-sm text-muted-foreground">{tr("No results reported.")}</p> : (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Object.entries(totals).map(([k, v]) => <Stat key={k} label={METRIC_LABEL[k as MetricKey] ?? k} value={v.toLocaleString()} hint={tr("self-reported, not verified")} />)}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm uppercase tracking-widest text-muted-foreground">{tr("Reports")}</h2>
        {filtered.length === 0 ? <EmptyState title={tr("No reports in this range")} /> : (
          <div className="space-y-3">
            {filtered.map((l) => <LogCard key={l.id} l={l} who={name(l.user_id)} creator={creators.data?.find((c) => c.id === l.creator_id)?.stage_name} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function LogCard({ l, who, creator }: { l: Log & { daily_log_tasks?: { execution_id: string }[] }; who: string; creator?: string | undefined }) {
  const { t: tr } = useI18n();
  const m = (l.metrics ?? {}) as Record<string, number>;
  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="flex cursor-pointer flex-wrap items-center gap-2">
        <span className="font-medium">{who}</span>
        <span className="text-muted-foreground">{l.log_date}</span>
        <LogStatusPill s={l.status === "submitted" ? "submitted" : "draft"} />
        {creator && <Badge variant="outline">{creator}</Badge>}
        {l.area && <Badge variant="outline">{AREA_LABEL[l.area]}</Badge>}
        {l.edited_at && <span className="text-xs text-muted-foreground">{tr("edited")}</span>}
      </summary>
      <dl className="mt-3 grid gap-2">
        {([["Work completed", l.work_completed], ["Accomplishments", l.accomplishments], ["Blockers", l.blockers], ["Next priorities", l.next_priorities]] as const)
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}><dt className="text-xs uppercase tracking-widest text-muted-foreground">{k}</dt><dd className="whitespace-pre-wrap">{v}</dd></div>
          ))}
        <div className="text-xs text-muted-foreground">
          {l.daily_log_tasks?.length ?? 0} linked tasks (verified)
          {Object.entries(m).map(([k, v]) => ` · ${METRIC_LABEL[k as MetricKey] ?? k}: ${v} (self-reported)`).join("")}
          {l.focus_seconds_device != null && ` · Focus timer: ${fmt(l.focus_seconds_device * 1000)} (self-reported)`}
        </div>
      </dl>
    </details>
  );
}
