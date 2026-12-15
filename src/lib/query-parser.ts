export type QueryPeriod = "today" | "week" | "month" | "last_month" | "year";

export type QueryIntent = (
  | { type: "total_spent"; period: QueryPeriod; category?: string | undefined }
  | { type: "total_income"; period: QueryPeriod; category?: string | undefined }
  | { type: "highest_expense"; period: QueryPeriod }
  | { type: "category_breakdown"; period: QueryPeriod }
  | { type: "business_profit"; period: QueryPeriod }
  | { type: "member_spending"; memberName: string; period: QueryPeriod }
  | { type: "monthly_summary"; period: QueryPeriod }
  | { type: "monthly_history"; period: QueryPeriod }
  | { type: "monthly_comparison"; period: QueryPeriod }
  | { type: "total_savings"; period: QueryPeriod }
  | { type: "unknown"; raw: string }) & { month?: string };

const PERIOD_KEYWORDS: Record<string, QueryPeriod> = {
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
  let period: QueryPeriod = "month";
  for (const [key, value] of Object.entries(PERIOD_KEYWORDS)) {
    if (lower.includes(key)) {
      period = value;
      break;
    }
  }

  if (/last month|previous month/.test(lower)) period = "last_month";
  const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const namedIndex = monthNames.findIndex(name => new RegExp(`\\b${name}\\b`).test(lower));
  if (namedIndex >= 0) {
    const year = lower.match(/\b(20\d{2})\b/)?.[1] ?? String(new Date().getFullYear());
    const month = `${year}-${String(namedIndex + 1).padStart(2, "0")}`;
    return { ...parseQuery(lower.replace(monthNames[namedIndex] ?? "", "").replace(year, ""), mode), month };
  }
  if (/every month|all months|monthly history/.test(lower)) return { type: "monthly_history", period };
  if (/last month|previous month/.test(lower) && /current month|this month/.test(lower)) return { type: "monthly_comparison", period };
  if (/analytics|summary|overview/.test(lower) || (/income/.test(lower) && /expenses?|spent|spending/.test(lower))) return { type: "monthly_summary", period };
  if (/sav(?:ings?|ed)|income minus expenses/.test(lower)) return { type: "total_savings", period };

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
  options?: { memberNames?: Record<string, string>; mode?: "personal" | "business" | "family"; monthlySummaries?: import("@/components/money/monthly-analytics").MonthlySummary[]; now?: Date }
): string {
  const { memberNames = {}, mode = "personal" } = options ?? {};

  // Filter entries by period
  const now = options?.now ?? new Date();
  let filtered = entries;
  if (intent.type === "unknown") return "Try asking: \"How much did I spend this month?\"";
  const category = "category" in intent ? intent.category : undefined;
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const targetMonth = intent.month ?? (intent.period === "last_month" ? new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1)).toISOString().slice(0, 7) : currentMonth);
  const label = intent.month ? new Date(`${targetMonth}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) : intent.period === "last_month" ? "last month" : intent.period === "today" ? "today" : `this ${intent.period}`;
  const summaries = options?.monthlySummaries;
  const summaryText = (row: { income: number; expense: number; savings: number }) => `• Total income: ${inr(row.income)}\n• Total expenses: ${inr(row.expense)}\n• Savings: ${inr(row.savings)} (income − expenses)`;
  if (intent.type === "monthly_history" || intent.type === "monthly_comparison") {
    if (!summaries) return "Monthly analytics are not available yet. Please try again.";
    const lastMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1)).toISOString().slice(0, 7);
    const rows = intent.type === "monthly_comparison" ? summaries.filter(row => row.month === currentMonth || row.month === lastMonth) : summaries;
    return rows.map(row => `${row.month}:\n${summaryText(row)}${row.entry_count === 0 ? "\nNo entries recorded." : ""}`).join("\n\n");
  }
  const monthlyRow = summaries?.find(row => row.month === targetMonth);
  if (intent.month || intent.period === "month" || intent.period === "last_month") {
    filtered = entries.filter(e => e.entry_date.slice(0, 7) === targetMonth);
    if (summaries && !category) {
      const row = monthlyRow ?? { income: 0, expense: 0, savings: 0 };
      if (intent.type === "monthly_summary") return `Summary for ${label}:\n${summaryText(row)}`;
      if (intent.type === "total_savings") return `Savings for ${label}: ${inr(row.savings)} (income − expenses).`;
      if (intent.type === "total_income") return `You earned ${inr(row.income)} ${label}.`;
      if (intent.type === "total_spent") return `You spent ${inr(row.expense)} ${label}.`;
    }
  }

  if (intent.month || intent.period === "month" || intent.period === "last_month") {
    filtered = entries.filter(e => e.entry_date.slice(0, 7) === targetMonth);
  } else if (intent.period === "today") {
    const today = now.toISOString().slice(0, 10);
    filtered = entries.filter((e) => e.entry_date === today);
  } else if (intent.period === "week") {
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    filtered = entries.filter((e) => e.entry_date >= weekAgo);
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
    case "monthly_summary":
    case "total_savings": {
      const income = filtered.filter(e => e.kind === "income").reduce((sum, e) => sum + Number(e.amount), 0);
      const expense = filtered.filter(e => e.kind === "expense").reduce((sum, e) => sum + Number(e.amount), 0);
      return intent.type === "monthly_summary" ? `Summary for ${label}:\n${summaryText({ income, expense, savings: income - expense })}` : `Savings for ${label}: ${inr(income - expense)} (income − expenses).`;
    }
    case "total_spent": {
      const total = filtered
        .filter((e) => e.kind === "expense")
        .reduce((sum, e) => sum + Number(e.amount), 0);
      const periodLabel = label;
      const catLabel = intent.category ? ` on ${intent.category}` : "";
      return `You spent ${inr(total)}${catLabel} ${periodLabel}.`;
    }
    case "total_income": {
      const total = filtered
        .filter((e) => e.kind === "income")
        .reduce((sum, e) => sum + Number(e.amount), 0);
      const periodLabel = label;
      const catLabel = intent.category ? ` from ${intent.category}` : "";
      return `You earned ${inr(total)}${catLabel} ${periodLabel}.`;
    }
    case "highest_expense": {
      const expenses = filtered.filter((e) => e.kind === "expense");
      if (expenses.length === 0) return `No expenses recorded ${label}.`;
      const highest = expenses.reduce((max, e) => (Number(e.amount) > Number(max.amount) ? e : max));
      return `Highest expense ${label}: ${highest.category} – ${inr(Number(highest.amount))} on ${highest.entry_date}${highest.note ? ` (${highest.note})` : ""}.`;
    }
    case "category_breakdown": {
      const expenses = filtered.filter((e) => e.kind === "expense");
      if (expenses.length === 0) return `No expenses recorded ${label}.`;
      const map = new Map<string, number>();
      for (const e of expenses) map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount));
      const rows = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      const lines = rows.map(([cat, amt]) => `• ${cat}: ${inr(amt)}`);
      return `Top categories ${label}:\n${lines.join("\n")}`;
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