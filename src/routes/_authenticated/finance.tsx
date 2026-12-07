import { useWorkspaces, VENUSX_WORKSPACE_ID } from "@/lib/workspace";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useMe } from "@/lib/me";
import { postCreatorPayout } from "@/lib/payout.functions";
import { getVenuzStatus, setVenuzMapping, syncVenuzNow } from "@/lib/venuz.functions";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { bogotaDate, periodRange, type Period } from "@/lib/periods";
import {
  DEFAULT_AGENCY_SHARE_PCT,
  inRange,
  monthly,
  money,
  splitRevenue,
  summarizeCreatorBalances,
  summarize,
  validateTransactionCreator,
} from "@/lib/finance";
import { EmptyState, ErrorNote, Loading, PageHeader, Pill, Stat } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Kind = Database["public"]["Enums"]["txn_kind"];
type Transaction = {
  id: string;
  kind: Kind;
  amount: number;
  currency: string;
  occurred_on: string;
  category: string;
  description: string | null;
  creator_id: string | null;
  agency_share_pct: number | null;
  deduct_from_agency_cut: boolean;
  external_ref: string | null;
  shared_with_creator: boolean;
  creators: { stage_name: string } | null;
  source: string;
  external_status: string | null;
  archived_at: string | null;
  gross_amount: number | null;
  fee_amount: number | null;
};

function useBogotaToday() {
  const calc = () => bogotaDate(new Date().toISOString());
  const [d, setD] = useState(calc);
  useEffect(() => {
    const t = setInterval(() => setD(calc()), 30_000);
    return () => clearInterval(t);
  }, []);
  return d;
}

const PERIODS: [Period, string][] = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["last7", "Last 7 days"],
  ["week", "This week"],
  ["month", "This month"],
  ["lastMonth", "Last month"],
  ["custom", "Custom"],
];

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => ({
    meta: [
      { title: "Finance — VenusX Portal" },
      { name: "description", content: "Review VenusX revenue, expenses and creator payouts." },
      { property: "og:title", content: "Finance — VenusX Portal" },
      {
        property: "og:description",
        content: "Review VenusX revenue, expenses and creator payouts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Finance,
});

function Finance() {
  // Venuz is connected for VenusX only; other agencies never see its controls.
  const ws = useWorkspaces();
  const { data: me } = useMe();
  const { t, fmtDate } = useI18n();
  const qc = useQueryClient();
  const today = useBogotaToday();
  const [period, setPeriod] = useState<Period>("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const range = period === "custom" ? { from: customFrom, to: customTo } : periodRange(period, today);
  const from = range.from;
  const to = range.to;
  const [creator, setCreator] = useState("all");
  const [editing, setEditing] = useState<Transaction | null>(null);

  const txns = useQuery({
    queryKey: ["transactions", "all"],
    queryFn: async () => {
      // Voided imported rows are fetched only to show their status; summarize() excludes them.
      const { data, error } = await supabase
        .from("transactions")
        .select("*, creators(stage_name)")
        .or("archived_at.is.null,source.neq.manual")
        .order("occurred_on", { ascending: false })
        .limit(5000);
      if (error) throw error;
      return data as Transaction[];
    },
  });
  const creators = useQuery({
    queryKey: ["creators", "options"],
    queryFn: async () =>
      (
        await supabase
          .from("creators")
          .select("id,stage_name")
          .is("archived_at", null)
          .order("stage_name")
      ).data ?? [],
  });
  const deleteTransaction = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("delete_transaction", { _id: id });
      if (error) throw error;
      if (!data) throw new Error(t("Transaction was not found or deletion was not authorized."));
    },
    onError: (error) => {
      toast.error((error as Error).message);
    },
    onSuccess: () => toast.success(t("Transaction permanently deleted")),
    onSettled: () => qc.invalidateQueries({ queryKey: ["transactions"] }),
  });
  const voidPayout = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from("transactions")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", id)
        .eq("kind", "payout")
        .is("archived_at", null)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error(t("Transaction was not found or this change was not authorized."));
    },
    onError: (error) => toast.error((error as Error).message),
    onSuccess: () => toast.success(t("Payment voided")),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["portal-finance"] });
    },
  });
  const filtered = useMemo(
    () =>
      inRange(txns.data ?? [], from || undefined, to || undefined).filter(
        (t) => creator === "all" || t.creator_id === creator,
      ),
    [txns.data, from, to, creator],
  );
  const sums = summarize(filtered);
  // All-time balances: same summarize(), creator filter only, no date filter.
  const creatorRows = useMemo(
    () => (txns.data ?? []).filter((t) => creator === "all" || t.creator_id === creator),
    [txns.data, creator],
  );
  const lifetime = summarize(creatorRows);
  const creatorBalances = summarizeCreatorBalances(creatorRows);
  const periodLabel = t(PERIODS.find(([p]) => p === period)?.[1] ?? "");
  const primary = sums[0]?.currency;
  const chart = primary ? monthly(filtered, primary) : [];

  if (!me?.isExec)
    return <EmptyState title={t("Restricted")} body={t("Finance is limited to executives.")} />;

  return (
    <div>
      <PageHeader
        title={t("Finance")}
        subtitle={t("Every figure is computed from ledger entries below. Currencies are never combined.")}
        actions={<NewTxn creators={creators.data ?? []} ledger={txns.data ?? []} />}
      />
      {ws.data?.current?.id === VENUSX_WORKSPACE_ID && <VenuzPanel creators={creators.data ?? []} manual={(txns.data ?? []).filter((t) => t.source === "manual" && t.kind === "revenue" && !t.archived_at)} />}
      <div className="mb-3 flex flex-wrap gap-2">
        {PERIODS.map(([p, label]) => (
          <Button
            key={p}
            size="sm"
            variant={period === p ? "default" : "outline"}
            onClick={() => {
              if (p === "custom" && !customFrom) {
                setCustomFrom(from);
                setCustomTo(to);
              }
              setPeriod(p);
            }}
          >
            {t(label)}
          </Button>
        ))}
      </div>
      <div className="mb-6 flex flex-wrap items-end gap-3">
        {period === "custom" ? (
          <>
            <div className="space-y-1">
              <Label className="text-xs">{t("From")}</Label>
              <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("To")}</Label>
              <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {from === to ? fmtDate(from) : `${fmtDate(from)} → ${fmtDate(to)}`} · {t("Bogotá time")}
          </p>
        )}
        <Select value={creator} onValueChange={setCreator}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("All creators")}</SelectItem>
            {(creators.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.stage_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {txns.isLoading ? (
        <Loading />
      ) : txns.error ? (
        <ErrorNote error={txns.error} retry={() => txns.refetch()} />
      ) : (
        <>
          {sums.length === 0 ? (
            <EmptyState
              title={t("No entries in this range")}
              body={t("Record revenue, expenses or payouts to build your ledger.")}
            />
          ) : (
            sums.map((s) => {
              const life = lifetime.find((l) => l.currency === s.currency);
              const creatorPct = s.revenue > 0 ? Math.round((s.creatorRevenue / s.revenue) * 1000) / 10 : 0;
              const agencyPct = s.revenue > 0 ? Math.round((s.agencyRevenue / s.revenue) * 1000) / 10 : 0;
              return (
                <section key={s.currency} className="mb-8 space-y-4" aria-label={`${t("Summary")} ${s.currency}`}>
                  <div className="rounded-lg border border-gold/40 bg-card p-5 sm:p-6">
                    <p className="text-xs uppercase tracking-widest text-muted-foreground">
                      {t("Total earned")} · {s.currency} · {periodLabel}
                    </p>
                    <p className="mt-2 break-words text-3xl font-semibold text-gold sm:text-4xl">
                      {money(s.revenue, s.currency)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("Net revenue after OnlyFans fees, including payments OnlyFans is still holding (pending). Reversed payments are excluded.")}
                    </p>
                    <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <div className="bg-foreground/70" style={{ width: `${creatorPct}%` }} />
                      <div className="bg-gold" style={{ width: `${agencyPct}%` }} />
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <Stat
                        label={`${t("Creator earnings")} · ${creatorPct}%`}
                        value={money(s.creatorRevenue, s.currency)}
                        hint={t("The creators' portion of the total above.")}
                      />
                      <Stat
                        label={`${t("Agency earnings")} · ${agencyPct}%`}
                        value={<span className="text-gold">{money(s.agencyRevenue, s.currency)}</span>}
                        hint={t("The agency's portion of the total above. Both portions add up to Total earned; neither is extra income.")}
                      />
                    </div>
                  </div>
                  <div>
                    <h2 className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">{t("Agency result")} · {periodLabel}</h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <Stat label={t("Agency share")} value={money(s.agencyRevenue, s.currency)} hint={t("Agency earnings in this period.")} />
                      <Stat
                        label={t("Agency expenses")}
                        value={money(s.deductibleExpenses, s.currency)}
                        hint={t("{amount} recorded in total; only expenses marked to deduct from the agency cut reduce profit.", { amount: money(s.expenses, s.currency) })}
                      />
                      <Stat
                        label={t("Agency net profit")}
                        value={<span className="text-gold">{money(s.netProfit, s.currency)}</span>}
                        hint={`${t("Agency share − agency expenses.")}${s.margin == null ? "" : ` ${(s.margin * 100).toFixed(1)}% ${t("margin")}`}`}
                      />
                    </div>
                  </div>
                  <div>
                    <h2 className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">{t("Creator settlements")}</h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <Stat label={`${t("Creator earnings")} · ${periodLabel}`} value={money(s.creatorRevenue, s.currency)} hint={t("Earned by creators in this period.")} />
                      <Stat label={`${t("Creator payouts")} · ${periodLabel}`} value={money(s.payouts, s.currency)} hint={t("Paid to creators in this period. Payouts are not agency expenses.")} />
                      <Stat
                        label={`${t("Outstanding creator balance")} · ${t("all time")}`}
                        value={money(life?.creatorBalance ?? 0, s.currency)}
                        hint={t("Everything creators have earned minus everything paid to them, regardless of the selected period.")}
                      />
                    </div>
                  </div>
                </section>
              );
            })
          )}
          {creatorBalances.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-1 font-medium">{t("Outstanding balance by creator")}</h2>
              <p className="mb-3 text-xs text-muted-foreground">{t("All time: total earned minus total paid.")}</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {creatorBalances.map((balance) => {
                  const creatorName =
                    creators.data?.find((item) => item.id === balance.creatorId)?.stage_name ??
                    (txns.data ?? []).find((item) => item.creator_id === balance.creatorId)?.creators
                      ?.stage_name ??
                    t("Creator");
                  return (
                    <Stat
                      key={`${balance.creatorId}:${balance.currency}`}
                      label={`${creatorName} · ${balance.currency}`}
                      value={money(balance.balance, balance.currency)}
                      hint={t("{earned} earned · {paid} paid", { earned: money(balance.creatorRevenue, balance.currency), paid: money(balance.payouts, balance.currency) })}
                    />
                  );
                })}
              </div>
            </section>
          )}
          {chart.length > 0 && (
            <div className="mb-6 h-64 rounded-lg border bg-card p-4">
              <ResponsiveContainer>
                <BarChart data={chart}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} />
                  <Tooltip
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }}
                  />
                  <Bar
                    dataKey="agencyRevenue"
                    name={`${t("Agency earnings")} (${primary})`}
                    fill="var(--chart-1)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name={t("Expenses")}
                    fill="var(--chart-4)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="max-w-full overflow-x-auto rounded-lg border bg-card">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="text-left text-xs uppercase tracking-widest text-muted-foreground">
                <tr>
                  <th className="p-3">{t("Date")}</th>
                  <th className="p-3">{t("Type")}</th>
                  <th className="p-3">{t("Creator")}</th>
                  <th className="p-3">{t("Category")}</th>
                  <th className="p-3 text-right">{t("Gross")}</th>
                  <th className="p-3 text-right">{t("OF fee")}</th>
                  <th className="p-3 text-right">{t("Net")}</th>
                  <th className="p-3">{t("Split")}</th>
                  <th className="p-3">{t("Source")}</th>
                  <th className="p-3">{t("Status")}</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((row) => {
                  const split = row.kind === "revenue" ? splitRevenue(Number(row.amount), row.agency_share_pct ?? 100) : null;
                  const statusKey = row.archived_at ? "reversed" : row.external_status === "pending" ? "pending" : "complete";
                  return (
                  <tr key={row.id} className={row.archived_at ? "text-muted-foreground" : ""}>
                    <td className="whitespace-nowrap p-3">{fmtDate(row.occurred_on)}</td>
                    <td className="p-3">
                      <Pill value={row.kind} label={t(row.kind)} />
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {row.creators?.stage_name ?? t("Agency")}
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {row.category}
                      {row.description ? ` · ${row.description}` : ""}
                    </td>
                    <td className="p-3 text-right text-muted-foreground">
                      {row.gross_amount != null ? money(Number(row.gross_amount), row.currency) : "—"}
                    </td>
                    <td className="p-3 text-right text-muted-foreground">
                      {row.fee_amount != null ? money(Number(row.fee_amount), row.currency) : "—"}
                    </td>
                    <td className={`p-3 text-right font-medium ${row.archived_at ? "line-through" : ""}`}>
                      {money(Number(row.amount), row.currency)}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {split ? (
                        <>
                          <div>{t("Creator")} {money(split.creator, row.currency)}</div>
                          <div className="text-gold">{t("Agency")} {money(split.agency, row.currency)} · {row.agency_share_pct ?? 100}%</div>
                        </>
                      ) : "—"}
                    </td>
                    <td className="p-3 text-xs">
                      <Pill value={row.source === "manual" ? "skipped" : "onboarding"} label={row.source === "manual" ? t("Manual") : row.source === "venuz" ? "Venuz" : t("Imported")} />
                    </td>
                    <td className="p-3 text-xs">
                      {row.source === "manual" ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <Pill
                          value={statusKey === "complete" ? "done" : statusKey === "pending" ? "pending" : "blocked"}
                          label={statusKey === "complete" ? t("Completed") : statusKey === "pending" ? t("Pending") : t("Reversed · not counted")}
                        />
                      )}
                    </td>
                    <td className="p-3 text-right">
                      {row.source === "manual" && (<>
                      {row.kind === "payout" && !row.archived_at && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={voidPayout.isPending}
                          onClick={() => {
                            if (confirm(t("Void this payment? It stays in the audit history and the creator balance is restored."))) voidPayout.mutate(row.id);
                          }}
                        >
                          {t("Void")}
                        </Button>
                      )}
                      <Button
                        aria-label={`${t("Edit")} ${row.category}`}
                        title={t("Edit transaction")}
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditing(row)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        aria-label={`${t("Delete")} ${t(row.kind)} ${row.category}`}
                        title={t("Permanently delete")}
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        disabled={deleteTransaction.isPending}
                        onClick={() => {
                          if (
                            confirm(
                              t("Permanently delete {item}? This cannot be undone.", { item: `${t(row.kind)} ${row.category}` }),
                            )
                          ) {
                            deleteTransaction.mutate(row.id);
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      </>)}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {editing && (
        <NewTxn
          key={editing.id}
          creators={creators.data ?? []}
          transaction={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function NewTxn({
  creators,
  ledger = [],
  transaction,
  onClose,
}: {
  creators: { id: string; stage_name: string }[];
  transaction?: Transaction | null;
  ledger?: Transaction[];
  onClose?: () => void;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(!!transaction);
  const makeInitialForm = () => ({
    kind: transaction?.kind ?? "none",
    amount: transaction ? String(transaction.amount) : "",
    currency: transaction?.currency ?? "none",
    occurred_on: transaction?.occurred_on ?? localDateString(),
    category: transaction?.category ?? "",
    description: transaction?.description ?? "",
    creator_id: transaction?.creator_id ?? "none",
    agency_share_pct:
      transaction?.agency_share_pct == null ? "" : String(transaction.agency_share_pct),
    deduct_from_agency_cut: transaction?.deduct_from_agency_cut ?? true,
    external_ref: transaction?.external_ref ?? "",
    shared_with_creator: transaction?.shared_with_creator ?? false,
  });
  const [f, setF] = useState(makeInitialForm);
  const [agencyShareEdited, setAgencyShareEdited] = useState(transaction?.agency_share_pct != null);
  const payoutRequest = useRef<{ key: string; id: string } | null>(null);
  const revenueSplit = splitRevenue(f.amount, f.agency_share_pct);
  const isNewPayout = !transaction && f.kind === "payout";
  const payoutBalances =
    isNewPayout && f.creator_id !== "none"
      ? summarizeCreatorBalances(ledger.filter((r) => r.creator_id === f.creator_id))
      : [];
  const m = useMutation({
    mutationFn: async () => {
      const amt = Number(f.amount);
      if (!Number.isFinite(amt) || !(amt > 0))
        throw new Error(t("Amount must be a finite number greater than 0"));
      if (!isCurrencyCode(f.currency)) throw new Error(t("Select USD, EUR, or COP."));
      const pct = f.agency_share_pct === "" ? null : Number(f.agency_share_pct);
      if (pct != null && (!Number.isFinite(pct) || pct < 0 || pct > 100))
        throw new Error(t("Agency % must be a number from 0 to 100"));
      if (f.kind !== "revenue" && f.kind !== "expense" && f.kind !== "payout")
        throw new Error(t("Select a transaction type"));
      const transactionKind: Kind = f.kind;
      if (transactionKind === "revenue" && pct == null)
        throw new Error(t("Enter the agency share percentage for this revenue."));
      const creatorId = f.creator_id === "none" ? null : f.creator_id;
      const creatorError = validateTransactionCreator(transactionKind, creatorId);
      if (creatorError) throw new Error(creatorError);
      if (!f.category.trim()) throw new Error(t("Enter a category."));
      const payload = {
        kind: transactionKind,
        amount: amt,
        currency: f.currency,
        occurred_on: f.occurred_on,
        category: f.category.trim(),
        description: f.description || null,
        creator_id: creatorId,
        agency_share_pct: transactionKind === "revenue" ? pct : null,
        deduct_from_agency_cut: transactionKind === "expense" ? f.deduct_from_agency_cut : true,
        external_ref: f.external_ref.trim() || null,
        shared_with_creator: f.shared_with_creator,
      };
      if (!transaction && transactionKind === "payout") {
        if (!creatorId) throw new Error(t("Select the creator receiving this payout."));
        const available = payoutBalances.find((b) => b.currency === f.currency)?.balance ?? 0;
        if (Math.round(amt * 100) > Math.round(available * 100))
          throw new Error(t("Payout exceeds the selected creator's available earned balance."));
        const payout = {
          creator_id: creatorId,
          amount: amt,
          currency: f.currency,
          occurred_on: f.occurred_on,
          category: f.category.trim(),
          description: payload.description,
          external_ref: payload.external_ref,
          shared_with_creator: f.shared_with_creator,
        };
        const key = JSON.stringify(payout);
        if (payoutRequest.current?.key !== key) {
          payoutRequest.current = { key, id: crypto.randomUUID() };
        }
        await postCreatorPayout({
          data: { id: payoutRequest.current.id, ...payout },
        });
        return;
      }

      const { data, error } = transaction
        ? await supabase.from("transactions").update(payload).eq("id", transaction.id).select("id")
        : await supabase.from("transactions").insert(payload).select("id");
      if (error)
        throw transactionKind !== "expense" && error.message.includes("external_ref")
          ? new Error(t("An entry with this reference already exists (duplicate import prevented)."))
          : error;
      if (!data?.length)
        throw new Error(t("Transaction was not found or this change was not authorized."));
    },
    onSuccess: () => {
      toast.success(transaction ? t("Entry updated") : t("Entry recorded"));
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["portal-finance"] });
      payoutRequest.current = null;
      setOpen(false);
      onClose?.();
      if (!transaction) {
        setF(makeInitialForm());
        setAgencyShareEdited(false);
      }
    },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onClose?.();
      }}
    >
      {!transaction && (
        <DialogTrigger asChild>
          <Button>{t("New entry")}</Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{transaction ? t("Edit ledger entry") : t("New ledger entry")}</DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (isNewPayout) {
              const who = creators.find((c) => c.id === f.creator_id)?.stage_name ?? "";
              const amount = isCurrencyCode(f.currency) && Number(f.amount) > 0 ? money(Number(f.amount), f.currency) : f.amount;
              if (!confirm(t("Record {amount} as already paid to {creator} on {date}?", { amount, creator: who, date: f.occurred_on }))) return;
            }
            m.mutate();
          }}
        >
          <div className="space-y-1">
            <Label>{t("Type")}</Label>
            <Select
              value={f.kind}
              onValueChange={(value) =>
                setF((current) => ({
                  ...current,
                  kind: value as Kind | "none",
                  agency_share_pct:
                    value === "revenue"
                      ? agencyShareEdited
                        ? current.agency_share_pct
                        : current.agency_share_pct || String(DEFAULT_AGENCY_SHARE_PCT)
                      : current.agency_share_pct,
                }))
              }
            >
              <SelectTrigger className="capitalize">
                <SelectValue placeholder={t("Select type")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("Select type")}</SelectItem>
                {(["revenue", "expense", "payout"] as Kind[]).map((k) => (
                  <SelectItem key={k} value={k} className="capitalize">
                    {t(k)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{t("Date")}</Label>
            <Input
              type="date"
              required
              value={f.occurred_on}
              onChange={(e) => setF({ ...f, occurred_on: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>{t("Amount")}</Label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={f.amount}
              onChange={(e) => setF({ ...f, amount: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>{t("Currency")}</Label>
            <Select value={f.currency} onValueChange={(v) => setF({ ...f, currency: v })}>
              <SelectTrigger>
                <SelectValue placeholder={t("Select currency")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("Select currency")}</SelectItem>
                <SelectItem value="USD">USD — {t("US Dollar")}</SelectItem>
                <SelectItem value="EUR">EUR — {t("Euro")}</SelectItem>
                <SelectItem value="COP">COP — {t("Colombian Peso")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{f.kind === "payout" ? t("Payment method") : t("Category")}</Label>
            <Input
              placeholder={f.kind === "payout" ? t("Bank transfer, Wise, cash…") : t("Enter a category")}
              required
              value={f.category}
              onChange={(e) => setF({ ...f, category: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>{f.kind === "payout" ? t("Source creator *") : t("Creator")}</Label>
            <Select value={f.creator_id} onValueChange={(v) => setF({ ...f, creator_id: v })}>
              <SelectTrigger>
                <SelectValue
                  placeholder={f.kind === "payout" ? t("Select source creator") : undefined}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">
                  {f.kind === "payout" ? t("Select a creator") : t("No creator attribution")}
                </SelectItem>
                {creators.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.stage_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isNewPayout && f.creator_id !== "none" && (
              <p className="text-xs text-muted-foreground" data-testid="payout-balance">
                {t("Outstanding balance")}:{" "}
                {payoutBalances.length
                  ? payoutBalances.map((b) => money(b.balance, b.currency)).join(" · ")
                  : money(0, isCurrencyCode(f.currency) ? f.currency : "USD")}
              </p>
            )}
          </div>
          {f.kind === "revenue" && (
            <div className="space-y-1">
              <Label>{t("Agency share %")}</Label>
              <Input
                type="number"
                min="0"
                max="100"
                required
                placeholder={String(DEFAULT_AGENCY_SHARE_PCT)}
                value={f.agency_share_pct}
                onChange={(e) => {
                  setAgencyShareEdited(true);
                  setF({ ...f, agency_share_pct: e.target.value });
                }}
              />
              <p className="text-xs text-muted-foreground">
                {f.currency !== "none" && revenueSplit ? (
                  <>
                    {t("Agency")}: {money(revenueSplit.agency, f.currency)}
                    {` · ${t("Creator")}: `}
                    {money(revenueSplit.creator, f.currency)}
                  </>
                ) : (
                  t("Enter a valid amount and agency share to preview the revenue split.")
                )}
              </p>
            </div>
          )}
          {f.kind === "expense" && (
            <label className="sm:col-span-2 flex items-center gap-2 text-sm">
              <Checkbox
                checked={f.deduct_from_agency_cut}
                onCheckedChange={(checked) =>
                  setF((current) => ({
                    ...current,
                    deduct_from_agency_cut: checked === true,
                  }))
                }
              />
              {t("Deduct from agency cut")}
            </label>
          )}
          <div className="space-y-1">
            <Label>{f.kind === "payout" ? t("Payment reference") : t("External reference")}</Label>
            <Input
              placeholder={t("Prevents duplicates")}
              value={f.external_ref}
              onChange={(e) => setF({ ...f, external_ref: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label>{f.kind === "payout" ? t("Internal notes") : t("Description")}</Label>
            <Input
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </div>
          {f.creator_id !== "none" && (
            <label className="sm:col-span-2 flex items-center gap-2 text-sm">
              <Switch
                checked={f.shared_with_creator}
                onCheckedChange={(v) => setF({ ...f, shared_with_creator: v })}
              />
              {t("Visible to this creator")}
            </label>
          )}
          <Button className="sm:col-span-2" disabled={m.isPending}>
            {transaction ? t("Save changes") : isNewPayout ? t("Record creator payment") : t("Record")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isCurrencyCode(value: string): value is "USD" | "EUR" | "COP" {
  return value === "USD" || value === "EUR" || value === "COP";
}

type SyncRun = { started_at: string; finished_at: string | null; ok: boolean | null; error: string | null; inserted: number; updated: number; fetched: number };

function VenuzPanel({ creators, manual }: { creators: { id: string; stage_name: string }[]; manual: Transaction[] }) {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const status = useServerFn(getVenuzStatus);
  const sync = useServerFn(syncVenuzNow);
  const saveMap = useServerFn(setVenuzMapping);
  const st = useQuery({ queryKey: ["venuz", "status"], queryFn: () => status(), enabled: open, staleTime: 60_000 });
  const maps = useQuery({
    queryKey: ["venuz", "maps"],
    queryFn: async () =>
      (await supabase.from("onlymonster_accounts").select("id,creator_id,agency_share_pct,last_synced_at").eq("platform", "venuz")).data ?? [],
  });
  const lastRun = useQuery({
    queryKey: ["venuz", "run"],
    refetchInterval: 60_000,
    queryFn: async () =>
      ((await supabase.from("integration_sync_runs").select("started_at,finished_at,ok,error,inserted,updated,fetched")
        .eq("provider", "venuz").order("started_at", { ascending: false }).limit(1)).data?.[0] ?? null) as SyncRun | null,
  });
  const syncM = useMutation({
    mutationFn: () => sync(),
    onSuccess: (r) => {
      if (r.skipped) toast.message(r.reason);
      else if ("failed" in r && r.failed) toast.error(r.error);
      else toast.success(`${"dryRun" in r && r.dryRun ? t("Test key — dry run: ") : ""}${t("{fetched} fetched, {inserted} new, {updated} updated", { fetched: r.fetched, inserted: r.inserted, updated: r.updated })}`);
    },
    onError: (e) => toast.error((e as Error).message),
    onSettled: () => { qc.invalidateQueries({ queryKey: ["venuz"] }); qc.invalidateQueries({ queryKey: ["transactions"] }); },
  });
  const mapM = useMutation({
    mutationFn: (d: { account_id: string; name: string | null; username: string | null; creator_id: string | null; agency_share_pct: number | null }) => saveMap({ data: d }),
    onSuccess: () => toast.success(t("Mapping saved")),
    onError: (e) => toast.error((e as Error).message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["venuz", "maps"] }),
  });
  const run = lastRun.data;
  const running = syncM.isPending || (run && !run.finished_at);
  const chip = running ? [t("Syncing…"), "text-gold"] : !run ? [t("Not synced yet"), "text-muted-foreground"]
    : run.ok ? [`${t("Last synced")} ${new Date(run.finished_at!).toLocaleString(locale === "es" ? "es-CO" : "en-US", { timeZone: "America/Bogota" })}`, "text-gold"] : [t("Sync failed"), "text-destructive"];
  const mapped = new Map((maps.data ?? []).map((m) => [m.id, m]));
  const mappedCreators = new Set((maps.data ?? []).map((m) => m.creator_id));
  const overlap = manual.filter((t) => t.creator_id && mappedCreators.has(t.creator_id)).length;
  return (
    <div className="mb-4 rounded-md border border-gold/30 p-3 text-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex">
        <div className="min-w-0 sm:flex-1">
          <span className="font-medium">{t("Venuz connection")}</span>{" "}
          <span className={`text-xs ${chip[1]}`}>· {chip[0]}</span>
          {run && !run.ok && run.error && <div className="truncate text-xs text-muted-foreground">{run.error}</div>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen((o) => !o)}>{open ? t("Hide") : t("Accounts")}</Button>
          <Button size="sm" disabled={!!running} onClick={() => syncM.mutate()}>{t("Sync now")}</Button>
        </div>
      </div>
      {open && (
        <div className="mt-3 space-y-2">
          {st.isLoading ? <Loading /> : !st.data ? null : !st.data.configured ? (
            <p className="text-muted-foreground">{t("Venuz API key is not configured yet.")}</p>
          ) : st.data.error ? (
            <p className="text-red-400">{st.data.error}</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                {t("Key")} {"keyName" in st.data ? st.data.keyName : ""} · {"mode" in st.data && st.data.mode === "live" ? t("Live") : t("Test (dry run, never written to ledger)")}
                {"hasAnalytics" in st.data && !st.data.hasAnalytics ? ` · ${t("missing analytics:read permission")}` : ""}
                {" · "}{t("Ledger amount = OnlyFans net (after fee). Completed and pending payments count; reversed ones don't.")}
              </p>
              {overlap > 0 && (
                <p className="text-xs text-gold">
                  {t("{count} manual revenue entries exist for linked creators. Check for overlap with Venuz imports and void duplicates manually.", { count: overlap })}
                </p>
              )}
              {st.data.accounts.length === 0 && <p className="text-muted-foreground">{t("No Venuz accounts available for this key.")}</p>}
              {st.data.accounts.map((a) => {
                const m = mapped.get(a.id);
                return (
                  <div key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex">
                    <div className="min-w-0 sm:flex-1">
                      <div className="truncate">{a.name}{a.username ? ` · @${a.username}` : ""}</div>
                      <div className={`text-xs ${a.state === "connected" ? "text-gold" : "text-red-400"}`}>{t(a.state)}</div>
                    </div>
                    <Select
                      value={m?.creator_id ?? "none"}
                      onValueChange={(v) => mapM.mutate({ account_id: a.id, name: a.name, username: a.username, creator_id: v === "none" ? null : v, agency_share_pct: m?.agency_share_pct ?? null })}
                    >
                      <SelectTrigger className="w-44 shrink-0"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t("Not linked")}</SelectItem>
                        {creators.map((c) => (
                          <SelectItem key={c.id} value={c.id} disabled={mappedCreators.has(c.id) && m?.creator_id !== c.id}>{c.stage_name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
