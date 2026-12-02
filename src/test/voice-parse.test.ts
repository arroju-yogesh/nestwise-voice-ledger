import { describe, expect, it } from "vitest";
import { collectNewFinalSpeechText, parseVoiceText } from "@/lib/voice-parse";

describe("parseVoiceText", () => {
  it("understands Hindi spoken amounts", () => {
    expect(parseVoiceText("salary pachaas hazaar")[0]).toMatchObject({ kind: "income", amount: 50000 });
    expect(parseVoiceText("dawai do sau")[0]).toMatchObject({ amount: 200, category: "Health" });
    expect(parseVoiceText("kiraya dedh lakh")[0]).toMatchObject({ amount: 150000, category: "Rent" });
    expect(parseVoiceText("spent twenty five on milk")[0]).toMatchObject({ amount: 25 });
  });
  it("tags the payment method", () => {
    expect(parseVoiceText("paid groceries 500 by gpay")[0]?.payment).toBe("UPI");
    expect(parseVoiceText("petrol 1000 cash")[0]?.payment).toBe("Cash");
    expect(parseVoiceText("rent 15000")[0]?.payment).toBeUndefined();
  });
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

  it("reads a spaced thousands amount as one value", () => {
    expect(parseVoiceText("add today another expense of 20 000")).toMatchObject([
      { kind: "expense", amount: 20000, category: "Other" },
    ]);
  });

  it("accepts only new final speech results once", () => {
    const seen = new Set<string>();
    const results = [
      { transcript: "old partial", isFinal: true },
      { transcript: "Add expense of 20 000", isFinal: true },
    ];
    expect(collectNewFinalSpeechText(results, 1, seen)).toEqual(["Add expense of 20 000"]);
    expect(collectNewFinalSpeechText(results, 1, seen)).toEqual([]);
    expect(collectNewFinalSpeechText([{ transcript: "not final", isFinal: false }], 0, seen)).toEqual([]);
  });
});
