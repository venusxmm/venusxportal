import { describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n-core";
import { money, summarize } from "@/lib/finance";

describe("i18n", () => {
  it("translates to Spanish and falls back to English", () => {
    expect(translate("es", "Finance")).toBe("Finanzas");
    expect(translate("es", "Creator earnings")).toBe("Ganancias de la creadora");
    expect(translate("en", "Finance")).toBe("Finance");
    expect(translate("es", "Some untranslated text")).toBe("Some untranslated text");
  });
  it("interpolates values without changing them", () => {
    expect(translate("es", "{earned} earned · {paid} paid", { earned: money(10, "USD"), paid: money(4, "USD") }))
      .toBe(`${money(10, "USD")} generado · ${money(4, "USD")} pagado`);
  });
});

describe("finance balances", () => {
  const rows = [
    { kind: "revenue" as const, amount: 100, currency: "USD", occurred_on: "2026-10-10", agency_share_pct: 60, archived_at: null },
    { kind: "revenue" as const, amount: 50, currency: "USD", occurred_on: "2026-11-10", agency_share_pct: 60, archived_at: null },
    { kind: "payout" as const, amount: 30, currency: "USD", occurred_on: "2026-11-12", archived_at: null },
  ];
  it("all-time outstanding balance includes earlier periods; period balance does not", () => {
    expect(summarize(rows)[0]!.creatorBalance).toBe(30); // 40 + 20 earned − 30 paid
    const nov = rows.filter((r) => r.occurred_on >= "2026-11-01");
    expect(summarize(nov)[0]!.creatorBalance).toBe(-10); // 20 earned − 30 paid
  });
});
