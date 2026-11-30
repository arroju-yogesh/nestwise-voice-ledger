import { describe, expect, it } from "vitest";
import { expenseChange, previousMonth, type Entry } from "@/components/money/money";

const makeEntry = (kind: string, amount: number): Entry => ({
  id: `${kind}-${amount}`,
  user_id: "user-1",
  kind,
  amount,
  category: "Other",
  note: "",
  entry_date: "2026-03-01",
  shared: false,
});

describe("monthly money comparisons", () => {
  it("reports expenses as ₹3,200 lower while ignoring income", () => {
    const current = [makeEntry("expense", 1800), makeEntry("income", 50000)];
    const previous = [makeEntry("expense", 5000)];
    expect(expenseChange(current, previous)).toBe(-3200);
  });

  it("moves January comparisons to December of the previous year", () => {
    expect(previousMonth("2026-01")).toBe("2025-12");
  });
});
import { groupLabel } from "@/components/money/money";
describe("group sharing labels", () => {
  const groups = [{ id: "a", name: "Sharma family" }, { id: "b", name: "Parents" }];
  it("shows Personal when no group is checked", () => expect(groupLabel([], groups)).toBe("Personal"));
  it("names the single group", () => expect(groupLabel(["b"], groups)).toBe("Parents"));
  it("counts several groups", () => expect(groupLabel(["a", "b"], groups)).toBe("2 groups"));
});
