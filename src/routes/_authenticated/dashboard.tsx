import { useI18n } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/lib/me";
import { summarize, money } from "@/lib/finance";
import { EmptyState, Loading, PageHeader, Pill, Stat } from "@/components/portal";
import {
  agencyDate,
  executionOverdue,
  formatTime12,
  sortPortalTasks,
  type Execution,
} from "@/lib/task-executions";
import { Button } from "@/components/ui/button";
import { logStatus } from "@/lib/daily-logs";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Overview — VenusX Portal" },
      { name: "description", content: "View your VenusX agency overview and assigned work." },
      { property: "og:title", content: "Overview — VenusX Portal" },
      {
        property: "og:description",
        content: "View your VenusX agency overview and assigned work.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { t: tr } = useI18n();
  const { data: me } = useMe();
  if (!me) return <Loading />;
  if (me.roles.length === 0) return <Setup />;
  if (!me.isStaff && me.isCreator) return <CreatorRedirect />;
  if (!me.isStaff && me.roles.includes("partner"))
    return (
      <EmptyState
        title={tr("Partner workspace is not available yet")}
        body={tr("Partner access is reserved. Ask an Executive if you believe you received this role by mistake.")}
      />
    );
  return <StaffOverview />;
}

function CreatorRedirect() {
  const { t: tr } = useI18n();
  return (
    <div>
      <PageHeader title={tr("Welcome")} subtitle={tr("Your personal space lives in My Portal.")} />
      <Link to="/portal">
        <Button>{tr("Open My Portal")}</Button>
      </Link>
    </div>
  );
}

function Setup() {
  const { t: tr } = useI18n();
  const qc = useQueryClient();
  const exists = useQuery({
    queryKey: ["executives_exist"],
    queryFn: async () => (await supabase.rpc("executives_exist")).data ?? true,
  });
  const claim = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("claim_first_executive");
      if (error) throw error;
      if (!data) throw new Error(tr("An executive already exists."));
    },
    onSuccess: () => {
      toast.success(tr("You are now the first executive."));
      qc.invalidateQueries();
    },
    onError: (e) => toast.error((e as Error).message),
  });
  if (exists.isLoading) return <Loading />;
  return (
    <div className="mx-auto max-w-lg py-16">
      {exists.data === false ? (
        <EmptyState
          title={tr("First-run setup")}
          body={tr("No executive account exists yet. Claim the first executive seat for this account; you can then invite the second executive from Team & Access.")}
          action={
            <Button onClick={() => claim.mutate()} disabled={claim.isPending}>
              {tr("Become first executive")}
            </Button>
          }
        />
      ) : (
        <EmptyState
          title={tr("Waiting for access")}
          body={tr("Your account exists, but an executive still needs to assign you a role. Ask Ángel or Daniela to grant access in Team & Access.")}
        />
      )}
    </div>
  );
}

function StaffOverview() {
  const { t: tr } = useI18n();
  const { data: me } = useMe();
  // Same source as the Tasks Daily Schedule/Overdue views: permission-scoped executions,
  // trashed/purged excluded server-side. Key under "tasks" so task mutations refresh it.
  const today = agencyDate();
  const tasks = useQuery({
    queryKey: ["tasks", "agenda", today, me?.id, "overview"],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("task_agenda", { _date: today });
      if (error) throw error;
      return data as unknown as Execution[];
    },
  });
  const creators = useQuery({
    queryKey: ["creators", "count"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("creators")
        .select("status")
        .is("archived_at", null);
      if (error) throw error;
      return data;
    },
  });
  const month = new Date().toISOString().slice(0, 7);
  const txns = useQuery({
    enabled: !!me?.isExec,
    queryKey: ["transactions", "month", month],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select(
          "kind,amount,currency,occurred_on,agency_share_pct,deduct_from_agency_cut,archived_at",
        )
        .gte("occurred_on", month + "-01");
      if (error) throw error;
      return data;
    },
  });

  const now = new Date();
  const seen = new Set<string>();
  const all = sortPortalTasks(
    (tasks.data ?? []).filter(
      (t) =>
        !t.archived_at &&
        !["done", "skipped", "cancelled"].includes(t.status) &&
        !seen.has(`${t.task_id}:${t.occurrence_date ?? t.scheduled_date}`) &&
        !!seen.add(`${t.task_id}:${t.occurrence_date ?? t.scheduled_date}`),
    ),
  );
  const mine = all.filter((t) => t.owner_id === me?.id);
  const overdue = all.filter((t) => executionOverdue(t, now));
  const critical = all.filter((t) => t.priority === "critical");
  const list = me?.isExec ? all : mine;
  const fin = summarize(txns.data ?? []);

  return (
    <div>
      <PageHeader
        title={`Good to see you${me?.name ? ", " + me.name.split(" ")[0] : ""}`}
        subtitle={tr("Live view from your agency records.")}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label={tr("Active creators")}
          value={creators.data?.filter((c) => c.status === "active").length ?? "—"}
        />
        <Stat
          label={tr("Onboarding")}
          value={creators.data?.filter((c) => c.status === "onboarding").length ?? "—"}
        />
        <Stat label={tr("Overdue tasks")} value={overdue.length} />
        <Stat label={tr("Critical open")} value={critical.length} />
      </div>

      <TodayLogCard />

      {me?.isExec && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm uppercase tracking-widest text-muted-foreground">
            {tr("This month")}
          </h2>
          {fin.length === 0 ? (
            <EmptyState
              title={tr("No financial records this month")}
              body={tr("Add revenue and expenses in Finance to see results here.")}
            />
          ) : (
            fin.map((s) => (
              <div key={s.currency} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat label={`Revenue · ${s.currency}`} value={money(s.revenue, s.currency)} />
                <Stat
                  label={tr("Expenses")}
                  value={money(s.expenses, s.currency)}
                  hint={`${money(s.deductibleExpenses, s.currency)} deducted from agency cut`}
                />
                <Stat label={tr("Agency share")} value={money(s.agencyRevenue, s.currency)} />
                <Stat
                  label={tr("Net profit")}
                  value={<span className="text-gold">{money(s.netProfit, s.currency)}</span>}
                  hint={s.margin == null ? undefined : `${(s.margin * 100).toFixed(1)}% margin`}
                />
              </div>
            ))
          )}
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-sm uppercase tracking-widest text-muted-foreground">
          {me?.isExec ? tr("Open priorities") : tr("My assignments")}
        </h2>
        {tasks.isLoading ? (
          <Loading />
        ) : list.length === 0 ? (
          <EmptyState title={tr("Nothing open")} body={tr("Create tasks in the Tasks area.")} />
        ) : (
          <div className="divide-y rounded-lg border bg-card">
            {list.slice(0, 10).map((t) => (
              <Link
                key={t.id}
                to="/tasks"
                className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent"
              >
                <span className="flex-1 truncate">{t.title}</span>
                <Pill value={t.priority} />
                <span
                  className={
                    executionOverdue(t, now) ? "text-destructive" : "text-muted-foreground"
                  }
                >
                  {t.scheduled_date ?? "—"} · {formatTime12(t.due_time)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function TodayLogCard() {
  const { t: tr } = useI18n();
  const { data: me } = useMe();
  const today = agencyDate();
  const logs = useQuery({
    enabled: !!me,
    queryKey: ["daily_logs", "overview", today, me?.id],
    queryFn: async () => {
      let q = supabase.from("daily_logs").select("id,user_id,status,blockers,blocker_resolved_at,log_date");
      q = me!.isExec ? q.gte("log_date", recentStart(today)) : q.eq("user_id", me!.id).eq("log_date", today);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });
  const team = useQuery({
    enabled: !!me?.isExec,
    queryKey: ["daily_logs", "team-members"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("daily_log_team");
      if (error) throw error;
      return data as unknown as { user_id: string; weekdays: number[] }[];
    },
  });
  if (!me) return null;
  const mine = logs.data?.find((l) => l.user_id === me.id && l.log_date === today);
  const label = mine?.status === "submitted" ? "Submitted" : mine ? "Draft" : "Missing";
  const todays = (logs.data ?? []).filter((l) => l.log_date === today);
  const expected = (team.data ?? []).filter((m) => logStatus(null, m.weekdays, today) !== "not_expected");
  const submitted = expected.filter((m) => todays.some((l) => l.user_id === m.user_id && l.status === "submitted"));
  const blockers = (logs.data ?? []).filter((l) => l.blockers && !l.blocker_resolved_at).length;
  return (
    <section className="mt-8 flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
      <div className="flex-1">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">{tr("Today's log")}</p>
        <p className={`mt-1 text-lg font-semibold ${label === "Submitted" ? "text-success" : label === "Draft" ? "text-gold" : "text-destructive"}`}>{label}</p>
      </div>
      {me.isExec && (
        <>
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground">{tr("Team submitted")}</p>
            <p className="mt-1 text-lg font-semibold">{submitted.length} / {expected.length}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground">{tr("Open blockers · 14d")}</p>
            <p className={`mt-1 text-lg font-semibold ${blockers ? "text-destructive" : ""}`}>{blockers}</p>
          </div>
        </>
      )}
      <Button asChild>
        <Link to="/daily-logs">{label === "Submitted" ? tr("Review log") : tr("Write today's log")}</Link>
      </Button>
    </section>
  );
}

function recentStart(today: string) {
  return new Date(new Date(today + "T12:00:00Z").getTime() - 13 * 86_400_000).toISOString().slice(0, 10);
}
