import { describe, expect, it } from "vitest";
import { spendingEstimate, type MonthlyCommitment } from "@/lib/spending-estimate";

const today = new Date(2026, 11, 11);
const rule: MonthlyCommitment = { kind: "expense", amount: 10000, active: true, starts_on: "2026-12-20", last_generated_month: null };
const entries = [{ kind: "income", amount: 50000 }, { kind: "expense", amount: 8000 }];

describe("conservative daily spending estimate", () => {
  it("reserves upcoming commitments and includes today in the remaining days", () => {
    expect(spendingEstimate(entries, [rule], "2026-12", today)).toEqual({ daily: 1523, available: 32000, reserved: 10000, daysRemaining: 21, income: 50000 });
  });
  it("does not subtract already generated commitments twice", () => {
    expect(spendingEstimate([...entries, { kind: "expense", amount: 10000 }], [{ ...rule, last_generated_month: "2026-12" }], "2026-12", today)?.available).toBe(32000);
  });
  it("ignores paused rules, future-month rules, and anticipated income", () => {
    const rules = [{ ...rule, active: false }, { ...rule, starts_on: "2027-01-01" }, { ...rule, kind: "income", amount: 90000 }];
    expect(spendingEstimate(entries, rules, "2026-12", today)?.available).toBe(42000);
  });
  it("returns zero daily spending and preserves a deficit", () => {
    expect(spendingEstimate([{ kind: "expense", amount: 1000 }], [], "2026-12", today)).toMatchObject({ daily: 0, available: -1000, income: 0 });
  });
  it("does not show today's estimate for a past or future month", () => {
    expect(spendingEstimate(entries, [], "2026-11", today)).toBeNull();
    expect(spendingEstimate(entries, [], "2027-01", today)).toBeNull();
  });
  it("uses one remaining day on month end and handles leap February", () => {
    expect(spendingEstimate(entries, [], "2026-12", new Date(2026, 11, 31))?.daily).toBe(42000);
    expect(spendingEstimate(entries, [], "2028-02", new Date(2028, 1, 28))?.daysRemaining).toBe(2);
  });
});