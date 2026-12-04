import { describe, expect, it } from "vitest";
import { budgetAlertStatus, categoryExpenseTotal, expenseChange, previousMonth, type Entry } from "@/components/money/money";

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

describe("monthly budget calculations", () => {
  it("sums only expenses in the selected category", () => {
    const entries = [
      { ...makeEntry("expense", 1200), category: "Rent" },
      { ...makeEntry("expense", 300), category: "Rent" },
      { ...makeEntry("expense", 500), category: "Food" },
      { ...makeEntry("income", 50000), category: "Rent" },
    ];
    expect(categoryExpenseTotal(entries, "Rent")).toBe(1500);
  });

  it("keeps spending below 80% in the normal state", () => {
    expect(budgetAlertStatus(79, 100)).toBe("normal");
  });

  it("warns when 80% of a budget is used", () => {
    expect(budgetAlertStatus(80, 100)).toBe("approaching");
  });

  it("marks an exactly used limit as reached", () => {
    expect(budgetAlertStatus(100, 100)).toBe("reached");
  });

  it("marks spending above the limit as over budget", () => {
    expect(budgetAlertStatus(101, 100)).toBe("over");
  });
});
import { groupLabel } from "@/components/money/money";
describe("group sharing labels", () => {
  const groups = [{ id: "a", name: "Sharma family" }, { id: "b", name: "Parents" }];
  it("shows Personal when no group is checked", () => expect(groupLabel([], groups)).toBe("Personal"));
  it("names the single group", () => expect(groupLabel(["b"], groups)).toBe("Parents"));
  it("counts several groups", () => expect(groupLabel(["a", "b"], groups)).toBe("2 groups"));
});
