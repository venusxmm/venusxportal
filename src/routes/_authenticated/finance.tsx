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
  const { data: me } = useMe();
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
      if (!data) throw new Error("Transaction was not found or deletion was not authorized.");
    },
    onError: (error) => {
      toast.error((error as Error).message);
    },
    onSuccess: () => toast.success("Transaction permanently deleted"),
    onSettled: () => qc.invalidateQueries({ queryKey: ["transactions"] }),
  });
  const filtered = useMemo(
    () =>
      inRange(txns.data ?? [], from || undefined, to || undefined).filter(
        (t) => creator === "all" || t.creator_id === creator,
      ),
    [txns.data, from, to, creator],
  );
  const sums = summarize(filtered);
  const creatorBalances = summarizeCreatorBalances(filtered);
  const primary = sums[0]?.currency;
  const chart = primary ? monthly(filtered, primary) : [];

  if (!me?.isExec)
    return <EmptyState title="Restricted" body="Finance is limited to executives." />;

  return (
    <div>
      <PageHeader
        title="Finance"
        subtitle="Every figure is computed from ledger entries below. Currencies are never combined."
        actions={<NewTxn creators={creators.data ?? []} />}
      />
      <VenuzPanel creators={creators.data ?? []} manual={(txns.data ?? []).filter((t) => t.source === "manual" && t.kind === "revenue" && !t.archived_at)} />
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
            {label}
          </Button>
        ))}
      </div>
      <div className="mb-6 flex flex-wrap items-end gap-3">
        {period === "custom" ? (
          <>
            <div className="space-y-1">
              <Label className="text-xs">From</Label>
              <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">To</Label>
              <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {from === to ? from : `${from} → ${to}`} · Bogotá time
          </p>
        )}
        <Select value={creator} onValueChange={setCreator}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All creators</SelectItem>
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
              title="No entries in this range"
              body="Record revenue, expenses or payouts to build your ledger."
            />
          ) : (
            sums.map((s) => (
              <div
                key={s.currency}
                className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7"
              >
                <Stat label={`Revenue · ${s.currency}`} value={money(s.revenue, s.currency)} />
                <Stat label="Creator share" value={money(s.creatorRevenue, s.currency)} />
                <Stat label="Creator balance" value={money(s.creatorBalance, s.currency)} />
                <Stat label="Payouts" value={money(s.payouts, s.currency)} />
                <Stat label="Agency share" value={money(s.agencyRevenue, s.currency)} />
                <Stat
                  label="Expenses"
                  value={money(s.expenses, s.currency)}
                  hint={`${money(s.deductibleExpenses, s.currency)} deducted from agency cut`}
                />
                <Stat
                  label="Net profit"
                  value={<span className="text-gold">{money(s.netProfit, s.currency)}</span>}
                  hint={s.margin == null ? "—" : `${(s.margin * 100).toFixed(1)}% margin`}
                />
              </div>
            ))
          )}
          {creatorBalances.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-3 font-medium">Balances by creator</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {creatorBalances.map((balance) => {
                  const creatorName =
                    creators.data?.find((item) => item.id === balance.creatorId)?.stage_name ??
                    filtered.find((item) => item.creator_id === balance.creatorId)?.creators
                      ?.stage_name ??
                    "Creator";
                  return (
                    <Stat
                      key={`${balance.creatorId}:${balance.currency}`}
                      label={`${creatorName} balance · ${balance.currency}`}
                      value={money(balance.balance, balance.currency)}
                      hint={`${money(balance.creatorRevenue, balance.currency)} earned · ${money(balance.payouts, balance.currency)} paid`}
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
                    name={`Agency revenue (${primary})`}
                    fill="var(--chart-1)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="var(--chart-4)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="max-w-full overflow-x-auto rounded-lg border bg-card">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-xs uppercase tracking-widest text-muted-foreground">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Creator</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3">Agency %</th>
                  <th className="p-3">Source · Status</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((t) => (
                  <tr key={t.id} className={t.archived_at ? "text-muted-foreground line-through" : ""}>
                    <td className="p-3">{t.occurred_on}</td>
                    <td className="p-3">
                      <Pill value={t.kind} />
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {t.category}
                      {t.description ? ` · ${t.description}` : ""}
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {t.creators?.stage_name ?? "Agency"}
                    </td>
                    <td className="p-3 text-right font-medium">
                      {money(Number(t.amount), t.currency)}
                      {t.gross_amount != null && (
                        <div className="text-[11px] font-normal text-muted-foreground">
                          net · gross {money(Number(t.gross_amount), t.currency)} · OF fee {money(Number(t.fee_amount ?? 0), t.currency)}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {t.kind === "revenue" ? `${t.agency_share_pct ?? 100}%` : "—"}
                    </td>
                    <td className="p-3 text-xs">
                      {t.source === "manual" ? (
                        <span className="text-muted-foreground">Manual</span>
                      ) : (
                        <span className="text-gold">
                          {t.source === "venuz" ? "Venuz" : "Imported"}
                          {t.external_status && t.external_status !== "complete" ? ` · ${t.external_status}` : ""}
                          {t.archived_at ? " · not counted" : ""}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      {t.source === "manual" && (<>
                      <Button
                        aria-label={`Edit ${t.category}`}
                        title="Edit transaction"
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditing(t)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        aria-label={`Delete ${t.kind} ${t.category}`}
                        title={`Permanently delete ${t.kind}`}
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        disabled={deleteTransaction.isPending}
                        onClick={() => {
                          if (
                            confirm(
                              `Permanently delete ${t.kind} ${t.category}? This cannot be undone.`,
                            )
                          ) {
                            deleteTransaction.mutate(t.id);
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      </>)}
                    </td>
                  </tr>
                ))}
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
  transaction,
  onClose,
}: {
  creators: { id: string; stage_name: string }[];
  transaction?: Transaction | null;
  onClose?: () => void;
}) {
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
  const m = useMutation({
    mutationFn: async () => {
      const amt = Number(f.amount);
      if (!Number.isFinite(amt) || !(amt > 0))
        throw new Error("Amount must be a finite number greater than 0");
      if (!isCurrencyCode(f.currency)) throw new Error("Select USD, EUR, or COP.");
      const pct = f.agency_share_pct === "" ? null : Number(f.agency_share_pct);
      if (pct != null && (!Number.isFinite(pct) || pct < 0 || pct > 100))
        throw new Error("Agency % must be a number from 0 to 100");
      if (f.kind !== "revenue" && f.kind !== "expense" && f.kind !== "payout")
        throw new Error("Select a transaction type");
      const transactionKind: Kind = f.kind;
      if (transactionKind === "revenue" && pct == null)
        throw new Error("Enter the agency share percentage for this revenue.");
      const creatorId = f.creator_id === "none" ? null : f.creator_id;
      const creatorError = validateTransactionCreator(transactionKind, creatorId);
      if (creatorError) throw new Error(creatorError);
      if (!f.category.trim()) throw new Error("Enter a category.");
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
        if (!creatorId) throw new Error("Select the creator receiving this payout.");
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
          ? new Error("An entry with this reference already exists (duplicate import prevented).")
          : error;
      if (!data?.length)
        throw new Error("Transaction was not found or this change was not authorized.");
    },
    onSuccess: () => {
      toast.success(transaction ? "Entry updated" : "Entry recorded");
      qc.invalidateQueries({ queryKey: ["transactions"] });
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
          <Button>New entry</Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{transaction ? "Edit ledger entry" : "New ledger entry"}</DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <div className="space-y-1">
            <Label>Type</Label>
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
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Select type</SelectItem>
                {(["revenue", "expense", "payout"] as Kind[]).map((k) => (
                  <SelectItem key={k} value={k} className="capitalize">
                    {k}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Date</Label>
            <Input
              type="date"
              required
              value={f.occurred_on}
              onChange={(e) => setF({ ...f, occurred_on: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>Amount</Label>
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
            <Label>Currency</Label>
            <Select value={f.currency} onValueChange={(v) => setF({ ...f, currency: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Select currency" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Select currency</SelectItem>
                <SelectItem value="USD">USD — US Dollar</SelectItem>
                <SelectItem value="EUR">EUR — Euro</SelectItem>
                <SelectItem value="COP">COP — Colombian Peso</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Category</Label>
            <Input
              placeholder="Enter a category"
              required
              value={f.category}
              onChange={(e) => setF({ ...f, category: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>{f.kind === "payout" ? "Source creator *" : "Creator"}</Label>
            <Select value={f.creator_id} onValueChange={(v) => setF({ ...f, creator_id: v })}>
              <SelectTrigger>
                <SelectValue
                  placeholder={f.kind === "payout" ? "Select source creator" : undefined}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">
                  {f.kind === "payout" ? "Select a creator" : "No creator attribution"}
                </SelectItem>
                {creators.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.stage_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {f.kind === "revenue" && (
            <div className="space-y-1">
              <Label>Agency share %</Label>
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
                    Agency: {money(revenueSplit.agency, f.currency)}
                    {" · Creator: "}
                    {money(revenueSplit.creator, f.currency)}
                  </>
                ) : (
                  "Enter a valid amount and agency share to preview the revenue split."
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
              Deduct from agency cut
            </label>
          )}
          <div className="space-y-1">
            <Label>External reference</Label>
            <Input
              placeholder="Prevents duplicates"
              value={f.external_ref}
              onChange={(e) => setF({ ...f, external_ref: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label>Description</Label>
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
              Visible to this creator
            </label>
          )}
          <Button className="sm:col-span-2" disabled={m.isPending}>
            {transaction ? "Save changes" : "Record"}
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
      else toast.success(`${"dryRun" in r && r.dryRun ? "Test key — dry run: " : ""}${r.fetched} fetched, ${r.inserted} new, ${r.updated} updated`);
    },
    onError: (e) => toast.error((e as Error).message),
    onSettled: () => { qc.invalidateQueries({ queryKey: ["venuz"] }); qc.invalidateQueries({ queryKey: ["transactions"] }); },
  });
  const mapM = useMutation({
    mutationFn: (d: { account_id: string; name: string | null; username: string | null; creator_id: string | null; agency_share_pct: number | null }) => saveMap({ data: d }),
    onSuccess: () => toast.success("Mapping saved"),
    onError: (e) => toast.error((e as Error).message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["venuz", "maps"] }),
  });
  const run = lastRun.data;
  const running = syncM.isPending || (run && !run.finished_at);
  const chip = running ? ["Syncing…", "text-gold"] : !run ? ["Not synced yet", "text-muted-foreground"]
    : run.ok ? [`Last synced ${new Date(run.finished_at!).toLocaleString()}`, "text-gold"] : ["Sync failed", "text-red-400"];
  const mapped = new Map((maps.data ?? []).map((m) => [m.id, m]));
  const mappedCreators = new Set((maps.data ?? []).map((m) => m.creator_id));
  const overlap = manual.filter((t) => t.creator_id && mappedCreators.has(t.creator_id)).length;
  return (
    <div className="mb-4 rounded-md border border-gold/30 p-3 text-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex">
        <div className="min-w-0 sm:flex-1">
          <span className="font-medium">Venuz connection</span>{" "}
          <span className={`text-xs ${chip[1]}`}>· {chip[0]}</span>
          {run && !run.ok && run.error && <div className="truncate text-xs text-muted-foreground">{run.error}</div>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Accounts"}</Button>
          <Button size="sm" disabled={!!running} onClick={() => syncM.mutate()}>Sync now</Button>
        </div>
      </div>
      {open && (
        <div className="mt-3 space-y-2">
          {st.isLoading ? <Loading /> : !st.data ? null : !st.data.configured ? (
            <p className="text-muted-foreground">Venuz API key is not configured yet.</p>
          ) : st.data.error ? (
            <p className="text-red-400">{st.data.error}</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                Key {"keyName" in st.data ? st.data.keyName : ""} · {"mode" in st.data && st.data.mode === "live" ? "Live" : "Test (dry run, never written to ledger)"}
                {"hasAnalytics" in st.data && !st.data.hasAnalytics ? " · missing analytics:read permission" : ""}
                {" · "}Ledger amount = OnlyFans net (after fee). Only complete transactions count.
              </p>
              {overlap > 0 && (
                <p className="text-xs text-gold">
                  {overlap} manual revenue entr{overlap === 1 ? "y exists" : "ies exist"} for linked creators. Check for overlap with Venuz imports and void duplicates manually.
                </p>
              )}
              {st.data.accounts.length === 0 && <p className="text-muted-foreground">No Venuz accounts available for this key.</p>}
              {st.data.accounts.map((a) => {
                const m = mapped.get(a.id);
                return (
                  <div key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex">
                    <div className="min-w-0 sm:flex-1">
                      <div className="truncate">{a.name}{a.username ? ` · @${a.username}` : ""}</div>
                      <div className={`text-xs ${a.state === "connected" ? "text-gold" : "text-red-400"}`}>{a.state}</div>
                    </div>
                    <Select
                      value={m?.creator_id ?? "none"}
                      onValueChange={(v) => mapM.mutate({ account_id: a.id, name: a.name, username: a.username, creator_id: v === "none" ? null : v, agency_share_pct: m?.agency_share_pct ?? null })}
                    >
                      <SelectTrigger className="w-44 shrink-0"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Not linked</SelectItem>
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
