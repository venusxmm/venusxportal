// Pure Venuz → ledger mapping rules (tested in src/lib/venuz.test.ts).
import { bogotaDate } from "@/lib/periods";
import { DEFAULT_AGENCY_SHARE_PCT } from "@/lib/finance";

export type VenuzTxn = {
  id: string;
  type: string;
  status: "complete" | "pending" | "reversed";
  gross_usd: number;
  fee_usd: number;
  net_usd: number;
  currency?: string | null;
  created_at: string;
};

export type LedgerImport = {
  external_ref: string;
  account_id: string;
  creator_id: string;
  agency_share_pct: number;
  net: number;
  gross: number;
  fee: number;
  currency: string;
  status: VenuzTxn["status"];
  type: string;
  occurred_at: string;
  occurred_on: string;
};

/** Ledger amount is OnlyFans net (fee already applied once by OnlyFans). `complete` and `pending` count; `reversed` is voided. */
export function toLedgerRow(
  t: VenuzTxn,
  accountId: string,
  creatorId: string,
  sharePct: number | null | undefined,
): LedgerImport {
  return {
    external_ref: `venuz:${accountId}:${t.id}`,
    account_id: accountId,
    creator_id: creatorId,
    agency_share_pct: sharePct ?? DEFAULT_AGENCY_SHARE_PCT,
    net: Number(t.net_usd),
    gross: Number(t.gross_usd),
    fee: Number(t.fee_usd),
    currency: String(t.currency || "USD").toUpperCase().slice(0, 3),
    status: t.status,
    type: t.type,
    occurred_at: t.created_at,
    occurred_on: bogotaDate(t.created_at),
  };
}

export const countsInLedger = (status: string) => status !== "reversed";

/** First UTC day to request: last good sync minus 35 days (OnlyFans hold/refund recheck), else first of month; max 365 days back. */
export function syncDateFrom(lastOk: string | null, now: Date): string {
  const floor = new Date(now.getTime() - 364 * 86400_000);
  let d: Date;
  if (lastOk) d = new Date(new Date(lastOk).getTime() - 35 * 86400_000);
  else d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  // Bogotá month start (00:00 -05:00) lies on the previous UTC day only for the first day; go 1 day earlier to cover it.
  d = new Date(d.getTime() - 86400_000);
  if (d < floor) d = floor;
  return d.toISOString().slice(0, 10);
}
