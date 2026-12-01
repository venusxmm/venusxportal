import { describe, expect, it } from "vitest";
import { summarize } from "./finance";

const rev = { kind: "revenue" as const, amount: 100, currency: "USD", occurred_on: "2026-11-01", agency_share_pct: 60, archived_at: null };
const pay = { kind: "payout" as const, amount: 25, currency: "USD", occurred_on: "2026-11-02", agency_share_pct: null, archived_at: null };

describe("creator payout settlement", () => {
  it("lowers outstanding by exactly the payout and leaves agency profit unchanged", () => {
    const before = summarize([rev])[0]!;
    const after = summarize([rev, pay])[0]!;
    expect(before.creatorBalance).toBe(40);
    expect(after.creatorBalance).toBe(15);
    expect(after.netProfit).toBe(before.netProfit);
  });
  it("a voided payout restores the balance", () => {
    const after = summarize([rev, { ...pay, archived_at: "2026-11-03T00:00:00Z" }])[0]!;
    expect(after.creatorBalance).toBe(40);
  });
});
