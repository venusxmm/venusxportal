import { describe, expect, it } from "vitest";
import { countsInLedger, syncDateFrom, toLedgerRow } from "@/lib/venuz";
import { splitRevenue, summarize } from "@/lib/finance";

const tx = { id: "of1", type: "tip", status: "complete" as const, gross_usd: 100, fee_usd: 20, net_usd: 80, currency: "USD", created_at: "2026-11-01T04:30:00Z" };

describe("venuz mapping", () => {
  it("uses OnlyFans net for the 60/40 split", () => {
    const r = toLedgerRow(tx, "acc", "cre", null);
    expect(r.net).toBe(80);
    expect(r.agency_share_pct).toBe(60);
    expect(splitRevenue(r.net, r.agency_share_pct)).toEqual({ agency: 48, creator: 32 });
  });
  it("dates by Bogotá: 04:30 UTC Nov 1 is still Oct 31", () => {
    expect(toLedgerRow(tx, "a", "c", 60).occurred_on).toBe("2026-10-31");
  });
  it("only complete transactions count; reversed and pending are voided", () => {
    expect(countsInLedger("complete")).toBe(true);
    expect(countsInLedger("reversed")).toBe(false);
    expect(countsInLedger("pending")).toBe(false);
    const rows = [
      { kind: "revenue" as const, amount: 80, currency: "USD", occurred_on: "2026-11-01", agency_share_pct: 60, archived_at: null },
      { kind: "revenue" as const, amount: 80, currency: "USD", occurred_on: "2026-11-01", agency_share_pct: 60, archived_at: "2026-11-02" },
    ];
    expect(summarize(rows)[0]!.agencyRevenue).toBe(48);
  });
  it("uses a creator-specific share when mapped", () => {
    expect(toLedgerRow(tx, "a", "c", 50).agency_share_pct).toBe(50);
  });
  it("external ref is stable per account+transaction (idempotent key)", () => {
    expect(toLedgerRow(tx, "a", "c", 60).external_ref).toBe(toLedgerRow({ ...tx, status: "reversed" }, "a", "c", 60).external_ref);
  });
  it("rechecks 7 days back after a sync, and covers month start on first sync", () => {
    const now = new Date("2026-11-20T12:00:00Z");
    expect(syncDateFrom("2026-11-20T11:00:00Z", now)).toBe("2026-11-12");
    expect(syncDateFrom(null, now)).toBe("2026-10-31");
  });
});
