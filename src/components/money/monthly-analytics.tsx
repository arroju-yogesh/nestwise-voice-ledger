import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PrivateValue } from "@/components/money/privacy";

export type MonthlySummary = { month: string; income: number; expense: number; savings: number; entry_count: number };

export function useMonthlyAnalytics(userId?: string, groupId?: string) {
  return useQuery({
    queryKey: ["entries", "monthly-analytics", userId, groupId ?? "personal"],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("monthly_finance_analytics", groupId ? { _group_id: groupId } : {});
      if (error) throw error;
      return (data ?? []).map(row => ({ ...row, income: Number(row.income), expense: Number(row.expense), savings: Number(row.savings) }));
    },
  });
}

export function monthLabel(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

const money = (value: number) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function MonthlyAnalytics({ userId, groupId, month, onMonthChange }: { userId: string; groupId?: string; month: string; onMonthChange: (month: string) => void }) {
  const query = useMonthlyAnalytics(userId, groupId);
  const now = new Date();
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const previous = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1)).toISOString().slice(0, 7);
  return <section aria-label="Monthly analytics" className="min-w-0 space-y-4 border-t pt-5">
    <div><h2 className="font-display text-xl font-semibold">Monthly analytics</h2><p className="mt-1 text-sm text-muted-foreground">Savings = total income − total expenses. Based on recorded entries, not your bank balance.</p></div>
    {query.isPending ? <p>Loading monthly analytics…</p> : query.isError ? <p role="alert">Monthly analytics could not be loaded. <button className="underline" onClick={() => void query.refetch()}>Try again</button></p> : <>
      <div className="grid gap-3 sm:grid-cols-2">{[[current, "Current month"], [previous, "Last month"]].map(([key, title]) => {
        const row = query.data.find(item => item.month === key);
        return <div key={key} className="min-w-0 rounded-lg border bg-card p-4">
          <h3 className="font-semibold">{title} · {monthLabel(key ?? current)}</h3>
          <dl className="mt-3 space-y-2 text-sm">{[["Total income", row?.income ?? 0], ["Total expenses", row?.expense ?? 0], ["Savings", row?.savings ?? 0]].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2"><dt>{label}</dt><dd className="font-semibold"><PrivateValue>{money(Number(value))}</PrivateValue></dd></div>)}</dl>
          {!row?.entry_count && <p className="mt-2 text-xs text-muted-foreground">No entries recorded.</p>}
        </div>;
      })}</div>
      <h3 className="font-semibold">Every month</h3>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-xs sm:text-sm"><caption className="sr-only">Monthly income, expenses, and savings history</caption>
          <thead className="bg-muted"><tr>{["Month", "Income", "Expenses", "Savings"].map(label => <th key={label} scope="col" className="whitespace-nowrap px-2 py-3 sm:px-3">{label}</th>)}</tr></thead>
          <tbody>{query.data.map(row => <tr key={row.month} className={row.month === month ? "bg-accent/30" : ""}>
            <th scope="row" className="whitespace-nowrap px-2 py-3 font-medium sm:px-3"><button className="text-primary underline" aria-label={`View ${monthLabel(row.month)}`} onClick={() => onMonthChange(row.month)}><span className="sm:hidden">{new Date(`${row.month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" })}</span><span className="hidden sm:inline">{monthLabel(row.month)}</span></button></th>
            {[row.income, row.expense, row.savings].map((value, index) => <td key={index} className="whitespace-nowrap px-2 py-3 sm:px-3"><PrivateValue>{money(value)}</PrivateValue></td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </>}
  </section>;
}