import { describe, expect, it } from "vitest";
import { parseVoiceText } from "@/lib/voice-parse";

describe("parseVoiceText", () => {
  it("splits salary as income and EMI as expense", () => {
    const r = parseVoiceText("I got a salary credited this month of 50,000, and I have already paid my EMI of 10,000");
    expect(r.map((e) => [e.kind, e.amount, e.category])).toEqual([
      ["income", 50000, "Salary"],
      ["expense", 10000, "EMI"],
    ]);
  });
  it("treats rent, loan deduction and groceries as expenses", () => {
    const r = parseVoiceText("rent 15000, loan deduction 5000 and groceries 3,200");
    expect(r.map((e) => [e.kind, e.amount, e.category])).toEqual([
      ["expense", 15000, "Rent"],
      ["expense", 5000, "Loan"],
      ["expense", 3200, "Groceries"],
    ]);
  });
  it("understands lakh", () => {
    expect(parseVoiceText("bonus of 1 lakh")[0]).toMatchObject({ kind: "income", amount: 100000 });
  });
  it("recognizes the requested Hindi and Telugu transliterations", () => {
    const r = parseVoiceText("tankhwah 50,000 and kiraya 15,000");
    expect(r.map((e) => [e.kind, e.amount, e.category])).toEqual([
      ["income", 50000, "Salary"],
      ["expense", 15000, "Rent"],
    ]);
  });
});
