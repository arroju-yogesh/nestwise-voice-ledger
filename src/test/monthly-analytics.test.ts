import { describe, expect, it } from "vitest";
import { answerQuery, parseQuery } from "@/lib/query-parser";
import type { MonthlySummary } from "@/components/money/monthly-analytics";
import type { Entry } from "@/components/money/money";

const now = new Date(2026, 11, 15);
const monthlySummaries: MonthlySummary[] = [
  { month: "2026-12", income: 50000, expense: 12000, savings: 38000, entry_count: 2 },
  { month: "2026-11", income: 20000, expense: 25000, savings: -5000, entry_count: 2 },
  { month: "2026-10", income: 0, expense: 0, savings: 0, entry_count: 0 },
];
const ask = (text: string) => answerQuery(parseQuery(text), [], { monthlySummaries, now });
describe("monthly finance chat", () => {
  it("shows current month income, expenses, and income minus expenses", () => {
    expect(ask("Show current month analytics")).toContain("Total income: ₹50,000");
    expect(ask("Show current month analytics")).toContain("Total expenses: ₹12,000");
    expect(ask("Show current month analytics")).toContain("Savings: ₹38,000");
  });
  it("uses last month's totals even without last month's entries in the selected list", () => {
    expect(ask("Show last month analytics")).toContain("Savings: ₹-5,000");
    expect(ask("Total expenses last month")).toBe("You spent ₹25,000 last month.");
  });
  it("answers savings questions", () => {
    expect(ask("What are my savings this month?")).toContain("₹38,000 (income − expenses)");
  });
  it("shows every month, including empty months", () => {
    const answer = ask("Show every month analytics");
    for (const row of monthlySummaries) expect(answer).toContain(row.month);
    expect(answer).toContain("No entries recorded.");
  });
  it("supports named months with a year", () => {
    expect(ask("Show November 2026 analytics")).toContain("Summary for November 2026");
    expect(ask("Show November 2026 analytics")).toContain("₹-5,000");
  });
  it("answers current and last month together", () => {
    const answer = ask("Show current month and last month analytics");
    expect(answer).toContain("2026-12:");
    expect(answer).toContain("2026-11:");
    expect(answer).not.toContain("2026-10:");
  });
  it("moves last month across a year boundary", () => {
    expect(answerQuery(parseQuery("Show last month analytics"), [], { monthlySummaries, now: new Date(2027, 0, 4) })).toContain("₹38,000");
  });
  it("calculates savings from entries and excludes other months", () => {
    const entry = (kind: string, amount: number, entry_date: string): Entry => ({ id: `${kind}-${entry_date}`, user_id: "me", kind, amount, entry_date, category: "Other", shared: false, note: "" });
    const rows = [entry("income", 50000, "2026-12-01"), entry("expense", 12000, "2026-12-03"), entry("income", 90000, "2027-01-01")];
    expect(answerQuery(parseQuery("What are my savings this month?"), rows, { now })).toContain("₹38,000");
  });
});