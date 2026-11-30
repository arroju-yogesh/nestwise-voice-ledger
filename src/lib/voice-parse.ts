export type ParsedEntry = { kind: "income" | "expense"; amount: number; category: string; note: string };

const INCOME: [RegExp, string][] = [
  [/\b(salar(y|ies)|tankhwah)\b/, "Salary"],
  [/\bbonus\b/, "Bonus"],
  [/\b(freelanc\w*|side income)\b/, "Freelance"],
  [/\binterest\b/, "Interest"],
  [/\brefund\w*\b/, "Refund"],
  [/\brent(al)? (income|received)\b/, "Rental income"],
  [/\b(income|earned|credited|received)\b/, "Income"],
];

const EXPENSE: [RegExp, string][] = [
  [/\bemis?\b/, "EMI"],
  [/\bloan\b/, "Loan"],
  [/\b(rent|kiraya)\b/, "Rent"],
  [/\b(grocer(y|ies)|vegetables?|milk)\b/, "Groceries"],
  [/\b(electricity|water|gas|internet|wifi|phone|mobile|recharge|bills?)\b/, "Bills"],
  [/\b(petrol|diesel|fuel|cab|taxi|uber|ola|bus|train|metro|travel)\b/, "Transport"],
  [/\b(school|college|tuition|fees?)\b/, "Education"],
  [/\b(medical|medicine|doctor|hospital|pharmacy)\b/, "Health"],
  [/\binsurance\b/, "Insurance"],
  [/\b(food|restaurant|dinner|lunch|breakfast|swiggy|zomato)\b/, "Food"],
  [/\b(shopping|clothes|amazon|flipkart)\b/, "Shopping"],
  [/\b(movie|netflix|entertainment|subscription)\b/, "Entertainment"],
  [/\b(paid|spent|spend|bought|expense|expenses|deducted|deduction|payment)\b/, "Other"],
];

const AMOUNT = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lakhs|lac|crore)?/;

export type SpeechTranscriptResult = { transcript: string; isFinal: boolean };

/** Keep only new final speech results; browsers may resend earlier results in later events. */
export function collectNewFinalSpeechText(
  results: readonly SpeechTranscriptResult[],
  resultIndex: number,
  seenFinals: Set<string>,
): string[] {
  const start = Math.max(0, Math.min(results.length, resultIndex));
  const added: string[] = [];
  for (const result of results.slice(start)) {
    const transcript = result.transcript.trim().replace(/\s+/g, " ");
    const key = transcript.toLocaleLowerCase();
    if (!result.isFinal || !transcript || seenFinals.has(key)) continue;
    seenFinals.add(key);
    added.push(transcript);
  }
  return added;
}

function toAmount(num: string, unit: string | undefined): number {
  const n = Number(num.replace(/,/g, ""));
  const mult: Record<string, number> = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, crore: 1e7 };
  return n * (unit ? mult[unit] ?? 1 : 1);
}

/** Splits a spoken sentence into income/expense entries using keyword rules. */
export function parseVoiceText(text: string): ParsedEntry[] {
  const segments = text
    .toLowerCase()
    .replace(/rs\.?|₹|rupees?/g, " ")
    .replace(/\b(\d{1,3})\s+(\d{3})\b/g, "$1$2")
    .split(/\band\b|\balso\b|\bthen\b|[;.!?]|,(?!\d{2,3}\b)/)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: ParsedEntry[] = [];
  for (const seg of segments) {
    const m = seg.match(AMOUNT);
    if (!m || !m[1]) continue;
    const amount = toAmount(m[1], m[2]);
    if (!(amount > 0)) continue;
    // A loan "deduction" or "EMI" is always an expense, so expense keywords win over generic income words.
    const exp = EXPENSE.find(([re]) => re.test(seg));
    const inc = INCOME.find(([re]) => re.test(seg));
    let kind: ParsedEntry["kind"] = "expense";
    let category = "Other";
    if (inc && (!exp || exp[1] === "Other")) {
      kind = "income";
      category = inc[1];
    } else if (exp) {
      category = exp[1];
    }
    out.push({ kind, amount, category, note: seg });
  }
  return out;
}
