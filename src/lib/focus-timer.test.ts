import { describe, expect, it } from "vitest";
import { addMinutes, elapsed, idle, pause, remaining, start, urgency, type FocusSession } from "./focus-timer";

const task = { id: "e", task_id: "t", title: "x", priority: "high", scheduled_date: null, projected: false };
describe("focus timers", () => {
  it("counts only running time across pause and resume", () => {
    let c = start(idle(), 0);
    c = pause(c, 10_000);
    c = start(c, 50_000);
    expect(elapsed(c, 55_000)).toBe(15_000);
  });
  it("keeps the remaining time after a reload (state from storage)", () => {
    const s: FocusSession = { task, durationMs: 30 * 60_000, clock: start(idle(), 0) };
    const restored = JSON.parse(JSON.stringify(s)) as FocusSession;
    expect(remaining(restored, 10 * 60_000)).toBe(20 * 60_000);
  });
  it("adds minutes after time is up", () => {
    const s: FocusSession = { task, durationMs: 60_000, clock: start(idle(), 0) };
    expect(urgency(s, 70_000)).toBe("over");
    expect(urgency(addMinutes(s, 5), 70_000)).toBe("calm");
  });
  it("turns urgent in the last 20% and final in the last minute", () => {
    const s: FocusSession = { task, durationMs: 10 * 60_000, clock: start(idle(), 0) };
    expect(urgency(s, 7 * 60_000)).toBe("calm");
    expect(urgency(s, 8.5 * 60_000)).toBe("urgent");
    expect(urgency(s, 9.5 * 60_000)).toBe("final");
  });
});
