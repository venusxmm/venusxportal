import { describe, expect, it } from "vitest";
import { cleanMetrics, isoWeekday, logStatus, metricsFor, recentDates, sumMetrics } from "./daily-logs";

describe("daily logs", () => {
  it("shows only area-relevant metrics to employees", () => {
    expect(metricsFor(["chatting"], false)).toEqual(["subscribers", "revenue_usd", "sales", "other"]);
    expect(metricsFor(["operations"], false)).toEqual(["other"]);
  });
  it("shows every metric to executives", () => {
    expect(metricsFor([], true)).toHaveLength(7);
  });
  it("marks missing only on scheduled working days", () => {
    expect(isoWeekday("2026-12-06")).toBe(7); // Sunday
    expect(logStatus(null, [1, 2, 3, 4, 5, 6], "2026-12-06")).toBe("not_expected");
    expect(logStatus(null, [1, 2, 3, 4, 5, 6], "2026-12-07")).toBe("missing");
    expect(logStatus({ status: "draft" }, [], "2026-12-07")).toBe("draft");
    expect(logStatus({ status: "submitted" }, [], "2026-12-07")).toBe("submitted");
  });
  it("rejects negative metrics and drops blanks", () => {
    expect(cleanMetrics({ sales: "3", subscribers: " " })).toEqual({ sales: 3 });
    expect(() => cleanMetrics({ sales: "-1" })).toThrow();
  });
  it("lists dates across month boundaries", () => {
    expect(recentDates("2026-12-01", 3)).toEqual(["2026-12-01", "2026-11-30", "2026-11-29"]);
  });
  it("sums metrics", () => {
    expect(sumMetrics([{ metrics: { sales: 2 } }, { metrics: { sales: 3, other: 1 } }])).toEqual({ sales: 5, other: 1 });
  });
});
