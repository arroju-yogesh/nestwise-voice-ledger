export type QueryIntent =
  | { type: "total_spent"; period: "today" | "week" | "month" | "year"; category?: string | undefined }
  | { type: "total_income"; period: "today" | "week" | "month" | "year"; category?: string | undefined }
  | { type: "highest_expense"; period: "today" | "week" | "month" | "year" }
  | { type: "category_breakdown"; period: "today" | "week" | "month" | "year" }
  | { type: "business_profit"; period: "today" | "week" | "month" | "year" }
  | { type: "member_spending"; memberName: string; period: "today" | "week" | "month" | "year" }
  | { type: "unknown"; raw: string };

const PERIOD_KEYWORDS: Record<string, "today" | "week" | "month" | "year"> = {
  today: "today",
  "this week": "week",
  week: "week",
  "this month": "month",
  month: "month",
  "this year": "year",
  year: "year",
};

const CATEGORY_SYNONYMS: Record<string, string[]> = {
  groceries: ["groceries", "grocery", "vegetables", "milk", "food items"],
  rent: ["rent", "kiraya"],
  bills: ["bills", "electricity", "water", "gas", "internet", "wifi", "phone", "recharge"],
  transport: ["transport", "petrol", "diesel", "fuel", "cab", "taxi", "uber", "ola", "bus", "train", "metro", "travel"],
  education: ["education", "school", "college", "tuition", "fees"],
  health: ["health", "medical", "medicine", "doctor", "hospital", "pharmacy"],
  food: ["food", "restaurant", "dinner", "lunch", "breakfast", "swiggy", "zomato"],
  shopping: ["shopping", "clothes", "amazon", "flipkart"],
  entertainment: ["entertainment", "movie", "netflix", "subscription"],
  "inventory purchase": ["inventory", "stock", "purchase", "supplier", "goods"],
  "supplier payment": ["supplier payment", "paid supplier", "vendor"],
  "staff wages": ["staff", "wages", "salary", "worker", "mazdoor"],
  "transport/delivery": ["delivery", "auto", "rickshaw", "petrol", "diesel"],
};

export function parseQuery(text: string, mode: "personal" | "business" | "family" = "personal"): QueryIntent {
  const lower = text.toLowerCase().trim();

  // Detect period
  let period: "today" | "week" | "month" | "year" = "month";
  for (const [key, value] of Object.entries(PERIOD_KEYWORDS)) {
    if (lower.includes(key)) {
      period = value;
      break;
    }
  }

  // Detect category
  let category: string | undefined;
  for (const [cat, synonyms] of Object.entries(CATEGORY_SYNONYMS)) {
    if (synonyms.some((s) => lower.includes(s))) {
      category = cat;
      break;
    }
  }

  // Business profit query
  if (
    lower.includes("profit") ||
    lower.includes("business profit") ||
    lower.includes("shop profit") ||
    lower.includes("estimated profit")
  ) {
    return { type: "business_profit", period };
  }

  // Member spending query (family mode)
  const memberMatch = lower.match(/(?:how much did|what did)\s+(\w+)\s+(?:spend|spent)/);
  if (memberMatch && mode === "family") {
    return { type: "member_spending", memberName: memberMatch[1] ?? "", period };
  }

  // Category breakdown
  if (
    lower.includes("breakdown") ||
    lower.includes("by category") ||
    lower.includes("category wise") ||
    (lower.includes("what") && lower.includes("categories"))
  ) {
    return { type: "category_breakdown", period };
  }

  // Highest expense
  if (
    lower.includes("highest") ||
    lower.includes("biggest") ||
    lower.includes("largest") ||
    lower.includes("maximum")
  ) {
    if (lower.includes("expense") || lower.includes("spent") || lower.includes("spending")) {
      return { type: "highest_expense", period };
    }
  }

  // Total spent
  if (
    (lower.includes("how much") || lower.includes("total")) &&
    (lower.includes("spend") || lower.includes("spent") || lower.includes("expense"))
  ) {
    return { type: "total_spent", period, category };
  }

  // Total income
  if (
    (lower.includes("how much") || lower.includes("total")) &&
    (lower.includes("earn") || lower.includes("earned") || lower.includes("income") || lower.includes("received"))
  ) {
    return { type: "total_income", period, category };
  }

  return { type: "unknown", raw: text };
}

import type { Entry } from "@/components/money/money";
import { inr } from "@/components/money/money";
import { businessProfit } from "@/components/money/money";

export function answerQuery(
  intent: QueryIntent,
  entries: Entry[],
  options?: { memberNames?: Record<string, string>; mode?: "personal" | "business" | "family" }
): string {
  const { memberNames = {}, mode = "personal" } = options ?? {};

  // Filter entries by period
  const now = new Date();
  let filtered = entries;
  if (intent.type === "unknown") return "Try asking: \"How much did I spend this month?\"";
  const category = "category" in intent ? intent.category : undefined;
  if (intent.period === "today") {
    const today = now.toISOString().slice(0, 10);
    filtered = entries.filter((e) => e.entry_date === today);
  } else if (intent.period === "week") {
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    filtered = entries.filter((e) => e.entry_date >= weekAgo);
  } else if (intent.period === "month") {
    const monthStart = now.toISOString().slice(0, 7) + "-01";
    filtered = entries.filter((e) => e.entry_date >= monthStart);
  } else if (intent.period === "year") {
    const yearStart = `${now.getFullYear()}-01-01`;
    filtered = entries.filter((e) => e.entry_date >= yearStart);
  }

  // Filter by category if specified
  if (category) {
    filtered = filtered.filter((e) =>
      e.category.toLowerCase().includes(category) ||
      CATEGORY_SYNONYMS[category]?.some((s) => e.category.toLowerCase().includes(s))
    );
  }

  switch (intent.type) {
    case "total_spent": {
      const total = filtered
        .filter((e) => e.kind === "expense")
        .reduce((sum, e) => sum + Number(e.amount), 0);
      const periodLabel = intent.period === "today" ? "today" : `this ${intent.period}`;
      const catLabel = intent.category ? ` on ${intent.category}` : "";
      return `You spent ${inr(total)}${catLabel} ${periodLabel}.`;
    }
    case "total_income": {
      const total = filtered
        .filter((e) => e.kind === "income")
        .reduce((sum, e) => sum + Number(e.amount), 0);
      const periodLabel = intent.period === "today" ? "today" : `this ${intent.period}`;
      const catLabel = intent.category ? ` from ${intent.category}` : "";
      return `You earned ${inr(total)}${catLabel} ${periodLabel}.`;
    }
    case "highest_expense": {
      const expenses = filtered.filter((e) => e.kind === "expense");
      if (expenses.length === 0) return `No expenses recorded ${intent.period === "today" ? "today" : `this ${intent.period}`}.`;
      const highest = expenses.reduce((max, e) => (Number(e.amount) > Number(max.amount) ? e : max));
      return `Highest expense ${intent.period === "today" ? "today" : `this ${intent.period}`}: ${highest.category} – ${inr(Number(highest.amount))} on ${highest.entry_date}${highest.note ? ` (${highest.note})` : ""}.`;
    }
    case "category_breakdown": {
      const expenses = filtered.filter((e) => e.kind === "expense");
      if (expenses.length === 0) return `No expenses recorded ${intent.period === "today" ? "today" : `this ${intent.period}`}.`;
      const map = new Map<string, number>();
      for (const e of expenses) map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount));
      const rows = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      const lines = rows.map(([cat, amt]) => `• ${cat}: ${inr(amt)}`);
      return `Top categories ${intent.period === "today" ? "today" : `this ${intent.period}`}:\n${lines.join("\n")}`;
    }
    case "business_profit": {
      if (mode !== "business") return "Profit estimation is available in Business mode.";
      const { sales, purchases, operating, profit } = businessProfit(filtered);
      return `Business summary ${intent.period === "today" ? "today" : `this ${intent.period}`}:\n• Sales: ${inr(sales)}\n• Inventory cost: ${inr(purchases)}\n• Operating expenses: ${inr(operating)}\n• **Estimated profit: ${inr(profit)}**`;
    }
    case "member_spending": {
      const memberId = Object.entries(memberNames).find(([, name]) =>
        name.toLowerCase().includes(intent.memberName.toLowerCase())
      )?.[0];
      if (!memberId) return `Member "${intent.memberName}" not found in this group.`;
      const memberEntries = filtered.filter((e) => e.user_id === memberId);
      const expense = memberEntries.filter((e) => e.kind === "expense").reduce((s, e) => s + Number(e.amount), 0);
      const income = memberEntries.filter((e) => e.kind === "income").reduce((s, e) => s + Number(e.amount), 0);
      const name = memberNames[memberId] || intent.memberName;
      return `${name} ${intent.period === "today" ? "today" : `this ${intent.period}`}:\n• Income: ${inr(income)}\n• Expenses: ${inr(expense)}\n• Net: ${inr(income - expense)}`;
    }
    default:
      return "I didn't understand that. Try asking: \"How much did I spend this week?\" or \"What's my shop's profit today?\"";
  }
}