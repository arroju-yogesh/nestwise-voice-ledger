export type SpendingEntry = { kind: string; amount: number };
export type MonthlyCommitment = {
  kind: string;
  amount: number;
  active: boolean;
  starts_on: string;
  last_generated_month: string | null;
};

// Recorded expenses already include generated recurring entries. Reserve only
// rules not generated for this month, so commitments are never counted twice.
export function spendingEstimate(entries: SpendingEntry[], commitments: MonthlyCommitment[], month: string, today: Date) {
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  if (month !== currentMonth) return null;
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const daysRemaining = daysInMonth - today.getDate() + 1;
  const monthEnd = `${month}-${String(daysInMonth).padStart(2, "0")}`;
  const income = entries.reduce((sum, entry) => sum + (entry.kind === "income" ? Number(entry.amount) : 0), 0);
  const spent = entries.reduce((sum, entry) => sum + (entry.kind === "expense" ? Number(entry.amount) : 0), 0);
  const reserved = commitments.reduce((sum, rule) => sum + (
    rule.active && rule.kind === "expense" && rule.starts_on <= monthEnd && rule.last_generated_month !== month
      ? Number(rule.amount) : 0
  ), 0);
  const available = income - spent - reserved;
  return { daily: Math.floor(Math.max(0, available) / daysRemaining), available, reserved, daysRemaining, income };
}