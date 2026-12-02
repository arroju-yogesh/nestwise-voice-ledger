export type ParsedEntry = { kind: "income" | "expense"; amount: number; category: string; note: string; confidence?: number; payment?: string };

const PAYMENT: [RegExp, string][] = [
  [/\b(upi|gpay|google pay|phonepe|phone pe|paytm|bhim)\b/, "UPI"],
  [/\b(card|credit card|debit card)\b/, "Card"],
  [/\b(cash|nakad|nagadu)\b/, "Cash"],
  [/\b(bank transfer|neft|imps|rtgs|net banking)\b/, "Bank"],
];

export function detectPayment(seg: string): string | undefined {
  return PAYMENT.find(([re]) => re.test(seg.toLowerCase()))?.[1];
}
export type VoiceMode = "personal" | "business";

const INCOME: [RegExp, string][] = [
  [/\b(salar(y|ies)|tankhwah|tankhwa|taankhwa|parduka|adalatul)\b/, "Salary"],
  [/\bbonus\b/, "Bonus"],
  [/\b(freelanc\w*|side income)\b/, "Freelance"],
  [/\binterest\b/, "Interest"],
  [/\brefund\w*\b/, "Refund"],
  [/\brent(al)? (income|received)\b/, "Rental income"],
  [/\b(income|earned|credited|received|milgaya|mila|prapt|vasulayindi|vasulu)\b/, "Income"],
];

const EXPENSE: [RegExp, string][] = [
  [/\bemis?\b/, "EMI"],
  [/\bloan\b/, "Loan"],
  [/\b(rent|kiraya|kiraye)\b/, "Rent"],
  [/\b(grocer(y|ies)|vegetables?|milk|sabzi|doodh|kirana|pachha|dupulu)\b/, "Groceries"],
  [/\b(electricity|water|gas|internet|wifi|phone|mobile|recharge|bills?|bijli|paani|bill|vidyut|neeru)\b/, "Bills"],
  [/\b(petrol|diesel|fuel|cab|taxi|uber|ola|bus|train|metro|travel|safar|yatayat|vahanam|pilustondi)\b/, "Transport"],
  [/\b(school|college|tuition|fees?|padhai|shiksha|vidya|vidyalayam)\b/, "Education"],
  [/\b(medical|medicine|doctor|hospital|pharmacy|dawa|dawai|dava|doctor|aspatal|vaidya|vaidyashala)\b/, "Health"],
  [/\binsurance\b/, "Insurance"],
  [/\b(food|restaurant|dinner|lunch|breakfast|swiggy|zomato|khana|khaana|bhojan|annam|tinidi)\b/, "Food"],
  [/\b(shopping|clothes|amazon|flipkart|shopping|kapde|vastra|vistaranam)\b/, "Shopping"],
  [/\b(movie|netflix|entertainment|subscription|manoranjan|cinema|rahasyam)\b/, "Entertainment"],
  [/\b(paid|spent|spend|bought|expense|expenses|deducted|deduction|payment|kharcha|kharche|diya|diyaa|chestanu|ceyali|vetti)\b/, "Other"],
];

// Business-specific keywords
const BUSINESS_INCOME: [RegExp, string][] = [
  [/\b(sale|sold|business|shop|daily sales|bulk order|becha|bechi|bikri)\b/, "Daily Sales"],
  [/\b(bulk|wholesale|thok|thok me)\b/, "Bulk Sales"],
  [/\b(online|order|zomato|swiggy|online order)\b/, "Online Orders"],
  [/\b(income|earned|received|milgaya|prapt)\b/, "Other Income"],
];

const BUSINESS_EXPENSE: [RegExp, string][] = [
  [/\b(inventory|stock|purchase|bought goods|supplier|maal|stock|kharid)\b/, "Inventory Purchase"],
  [/\b(supplier payment|paid supplier|vendor|supplier ko diya|vendor ko diya)\b/, "Supplier Payment"],
  [/\b(rent|shop rent|kiraya|kiraye|dukaan ka kiraya)\b/, "Rent"],
  [/\b(electricity|water|bill|bijli|paani|bijli ka bill|paani ka bill)\b/, "Electricity/Water"],
  [/\b(staff|wages|salary|worker|mazdoor|kaamgar|naukri)\b/, "Staff Wages"],
  [/\b(transport|delivery|auto|rickshaw|petrol|diesel|delivery|parivahan)\b/, "Transport/Delivery"],
  [/\b(packaging|box|bag|wrap|packing|dibba|thaili)\b/, "Packaging"],
  [/\b(marketing|advertisement|ad|promotion|vigyapan|publicity)\b/, "Marketing"],
  [/\b(equipment|machine|repair|maintenance|machine|marammat|repair)\b/, "Equipment"],
  [/\b(expense|spent|paid|kharcha|kharche|diya|diyaa)\b/, "Other Expense"],
];

const AMOUNT = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hazaar|hazar|hajar|hajaar|lakh|lakhs|lac|crore|sau|hundred)?\b/;

// Hindi/English number words to numeric (excludes amount units: k, lakh, crore, etc.)
const NUMBER_WORDS: Record<string, number> = {
  "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
  "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
  "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15,
  "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19, "twenty": 20,
  "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
  // Hindi transliterated (excluding hazaar/lakh/crore which are amounts)
  "ek": 1, "do": 2, "teen": 3, "chaar": 4, "paanch": 5, "chhe": 6, "saat": 7, "aath": 8, "nau": 9, "das": 10,
  "gyarah": 11, "barah": 12, "pandrah": 15, "bees": 20, "pachchees": 25, "pachees": 25, "tees": 30,
  "chaalis": 40, "chalis": 40, "pachaas": 50, "pachas": 50, "saath": 60, "sattar": 70, "assi": 80, "nabbe": 90,
  "dedh": 1.5, "dhai": 2.5, "dhaai": 2.5,
};

export type SpeechTranscriptResult = { transcript: string; isFinal: boolean; confidence?: number };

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
  const mult: Record<string, number> = { k: 1e3, thousand: 1e3, hazaar: 1e3, hazar: 1e3, hajar: 1e3, hajaar: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, crore: 1e7, sau: 100, hundred: 100 };
  return n * (unit ? mult[unit] ?? 1 : 1);
}

/** Splits a spoken sentence into income/expense entries using keyword rules. */
export function parseVoiceText(text: string, mode: VoiceMode = "personal"): ParsedEntry[] {
  const incomeKeywords = mode === "business" ? BUSINESS_INCOME : INCOME;
  const expenseKeywords = mode === "business" ? BUSINESS_EXPENSE : EXPENSE;

  const segments = text
    .toLowerCase()
    .replace(/rs\.?|₹|rupees?/g, " ")
    .replace(/\b(\d{1,3})\s+(\d{3})\b/g, "$1$2")
    .replace(/\b(\w+) dollars?\b/gi, "$1 dollars")
    .split(/\band\b|\balso\b|\bthen\b|[;.!?]|,(?!\d{2,3}\b)/)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: ParsedEntry[] = [];
  for (const seg of segments) {
    let text = seg;
    // Replace English number words with digits (e.g., "twenty five" -> "25")
    for (const [word, num] of Object.entries(NUMBER_WORDS)) {
      if (text.toLowerCase().includes(word)) {
        text = text.replace(new RegExp(`\\b${word}\\b`, "gi"), String(num));
      }
    }

    // "twenty five" -> "20 5" -> "25"
    text = text.replace(/\b([2-9]0) ([1-9])\b/g, (_, a: string, b: string) => String(Number(a) + Number(b)));
    const m = text.match(AMOUNT);
    if (!m || !m[1]) continue;
    const amount = toAmount(m[1], m[2]);
    if (!(amount > 0)) continue;

    // Calculate confidence based on whether amount was clearly spoken
    const confidence = getConfidence(seg, m[0]);

    const exp = expenseKeywords.find(([re]) => re.test(seg));
    const inc = incomeKeywords.find(([re]) => re.test(seg));
    // Strong income signals always override expense keywords (e.g., "salary credited" should be income)
    const strongIncomeSignal = /\b(salary|credited|received|income|earned|income|bonus|refund)\b/i.test(seg);
    let kind: ParsedEntry["kind"] = "expense";
    let category = mode === "business" ? "Other Expense" : "Other";
    if (inc && strongIncomeSignal) {
      kind = "income";
      category = inc[1];
    } else if (inc && (!exp || exp[1] === (mode === "business" ? "Other Expense" : "Other"))) {
      kind = "income";
      category = inc[1];
    } else if (exp) {
      category = exp[1];
    }
    const payment = detectPayment(seg);
    out.push({ kind, amount, category, note: seg, ...(payment ? { payment } : {}) });
  }
  return out;
}

function getConfidence(transcript: string, matchedAmount: string): number {
  // Higher confidence when amount is clearly a number with rupee/currency context
  const amountClear = /(\d[\d,]*|\d*\s\d+)/.test(matchedAmount);
  const hasCurrency = /rs\.?|₹|rupees?|rupee|doll[iy]?/i.test(transcript);
  const hasContext = /(spent|paid|salary|income|expense|emi|rent|groceries)/i.test(transcript);

  let score = 0;
  if (amountClear) score += 0.4;
  if (hasCurrency) score += 0.3;
  if (hasContext) score += 0.3;
  return Math.min(1, score);
}
