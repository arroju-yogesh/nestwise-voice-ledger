import { useEffect, useRef, useState } from "react";
import { CalendarDays, Mic, MicOff, Pause, Pencil, Play, Trash2, TriangleAlert, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { collectNewFinalSpeechText, parseVoiceText, type ParsedEntry, type VoiceMode } from "@/lib/voice-parse";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Link } from "@tanstack/react-router";
import { Progress } from "@/components/ui/progress";
import { useMonthlyAnalytics } from "@/components/money/monthly-analytics";
import { PrivateValue } from "@/components/money/privacy";

export type Entry = {
  id: string;
  user_id: string;
  kind: string;
  amount: number;
  category: string;
  note: string;
  entry_date: string;
  shared: boolean;
  entry_groups?: { group_id: string }[];
};

export type Group = { id: string; name: string };

export type Mode = "personal" | "family" | "business";

export function businessProfit(entries: Entry[]) {
  let sales = 0;
  let purchases = 0;
  let operating = 0;
  for (const e of entries) {
    if (e.kind === "income") sales += Number(e.amount);
    else {
      if (["Inventory Purchase", "Supplier Payment"].includes(e.category)) purchases += Number(e.amount);
      else operating += Number(e.amount);
    }
  }
  return { sales, purchases, operating, profit: sales - purchases - operating };
}

export function useMyGroups() {
  return useQuery({
    queryKey: ["groups", "mine"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return [] as Group[];
      const { data: m, error: me } = await supabase.from("group_members").select("group_id").eq("user_id", u.user.id);
      if (me) throw me;
      const ids = (m ?? []).map((x) => x.group_id);
      if (ids.length === 0) return [] as Group[];
      const { data, error } = await supabase.from("family_groups").select("id, name").in("id", ids).order("created_at");
      if (error) throw error;
      return data as Group[];
    },
  });
}

export function GroupPicker({ value, onChange, className = "mt-3" }: { value: string[]; onChange: (v: string[]) => void; className?: string }) {
  const groups = useMyGroups();
  if (groups.isLoading) return null;
  const list = groups.data ?? [];
  if (list.length === 0) {
    return (
      <p className={`${className} text-xs text-muted-foreground`}>
        Saved to your personal view only. <Link to="/family" className="font-medium text-primary underline">Create or join a family group</Link> to share entries.
      </p>
    );
  }
  return (
    <fieldset className={`${className} space-y-1.5`}>
      <legend className="text-sm font-medium">Include in family groups</legend>
      {list.map((g) => (
        <label key={g.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={value.includes(g.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, g.id] : value.filter((x) => x !== g.id))}
          />
          {g.name}
        </label>
      ))}
      {value.length === 0 && <p className="text-xs text-muted-foreground">Nothing checked: personal only.</p>}
    </fieldset>
  );
}

async function setEntryGroups(entryId: string, groupIds: string[]) {
  const { error: de } = await supabase.from("entry_groups").delete().eq("entry_id", entryId);
  if (de) throw de;
  if (groupIds.length) {
    const { error } = await supabase.from("entry_groups").insert(groupIds.map((group_id) => ({ entry_id: entryId, group_id })));
    if (error) throw error;
  }
  const { error: ue } = await supabase.from("entries").update({ shared: groupIds.length > 0 }).eq("id", entryId);
  if (ue) throw ue;
}

export const inr = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

export const thisMonth = () => new Date().toISOString().slice(0, 7);

export function previousMonth(month: string) {
  const [year = 2000, monthNumber = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 2, 1)).toISOString().slice(0, 7);
}

export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const end = new Date(Date.UTC(y ?? 2000, m ?? 1, 1)).toISOString().slice(0, 10);
  return { start, end };
}

export function totals(entries: Entry[]) {
  let income = 0;
  let expense = 0;
  for (const e of entries) {
    if (e.kind === "income") income += Number(e.amount);
    else expense += Number(e.amount);
  }
  return { income, expense, balance: income - expense };
}

export function expenseChange(entries: Entry[], previousEntries: Entry[]) {
  const expenseTotal = (rows: Entry[]) =>
    rows.reduce((sum, entry) => sum + (entry.kind === "expense" ? Number(entry.amount) : 0), 0);
  return expenseTotal(entries) - expenseTotal(previousEntries);
}

export function MonthlyComparison({ entries, previousEntries }: { entries: Entry[]; previousEntries: Entry[] }) {
  const difference = expenseChange(entries, previousEntries);
  const Icon = difference < 0 ? TrendingDown : difference > 0 ? TrendingUp : Wallet;
  const color = difference < 0 ? "text-income" : difference > 0 ? "text-expense" : "text-muted-foreground";
  const message = difference < 0
    ? `You spent ${inr(Math.abs(difference))} less than last month.`
    : difference > 0
      ? `You spent ${inr(difference)} more than last month.`
      : "Your spending is unchanged from last month.";

  return (
    <div aria-live="polite" className="flex items-center gap-3 rounded-lg border bg-accent/30 px-4 py-3 text-sm">
      <Icon aria-hidden="true" className={`size-5 shrink-0 ${color}`} />
      <p className={color}><PrivateValue>{message}</PrivateValue></p>
    </div>
  );
}

export function SummaryCards({ entries, userId, groupId, month }: { entries: Entry[]; userId?: string; groupId?: string; month?: string }) {
  const analytics = useMonthlyAnalytics(userId, groupId);
  if (userId && analytics.isPending) return <p>Loading monthly totals…</p>;
  if (userId && analytics.isError) return <p role="alert">Monthly totals could not be loaded.</p>;
  const row = analytics.data?.find(item => item.month === month);
  const t = userId ? { income: row?.income ?? 0, expense: row?.expense ?? 0, balance: row?.savings ?? 0 } : totals(entries);
  const items = [
    { label: "Total income", value: t.income, icon: TrendingUp, cls: "text-income" },
    { label: "Total expenses", value: t.expense, icon: TrendingDown, cls: "text-expense" },
    { label: "Savings", value: t.balance, icon: Wallet, cls: t.balance >= 0 ? "text-foreground" : "text-expense" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((i) => (
        <div key={i.label} className="min-w-0 rounded-lg border bg-card p-4 last:col-span-2 sm:last:col-span-1">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <i.icon className="size-4" /> {i.label}
          </div>
          <div className={`mt-2 break-words font-display text-2xl font-semibold ${i.cls}`}><PrivateValue>{inr(i.value)}</PrivateValue></div>
        </div>
      ))}
    </div>
  );
}

export function categoryExpenseTotal(entries: Entry[], category: string) {
  return entries.reduce(
    (total, entry) => total + (entry.kind === "expense" && entry.category === category ? Number(entry.amount) : 0),
    0,
  );
}

export type BudgetAlertStatus = "normal" | "approaching" | "reached" | "over";

export function budgetAlertStatus(spent: number, limit: number): BudgetAlertStatus {
  if (!(limit > 0)) return "normal";
  if (spent > limit) return "over";
  if (spent >= limit) return "reached";
  if (spent / limit >= 0.8) return "approaching";
  return "normal";
}

export function BudgetPlanner({
  entries,
  userId,
  month,
  groupId,
}: {
  entries: Entry[];
  userId: string;
  month: string;
  groupId?: string;
}) {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState("Rent");
  const [amount, setAmount] = useState("");
  const queryKey = ["budgets", userId, groupId ?? "personal"];
  const budgetsQuery = useQuery({
    queryKey,
    queryFn: async () => {
      let request = supabase.from("spending_budgets").select("*").order("category");
      if (groupId) request = request.eq("group_id", groupId);
      else request = request.is("group_id", null).eq("user_id", userId);
      const { data, error } = await request;
      if (error) throw error;
      return data;
    },
  });
  const budgets = budgetsQuery.data ?? [];
  const save = useMutation({
    mutationFn: async () => {
      const monthlyLimit = Number(amount);
      if (!(monthlyLimit > 0) || !Number.isFinite(monthlyLimit)) throw new Error("Enter a monthly limit above 0");
      let existingRequest = supabase.from("spending_budgets").select("id").eq("category", category);
      if (groupId) existingRequest = existingRequest.eq("group_id", groupId);
      else existingRequest = existingRequest.is("group_id", null).eq("user_id", userId);
      const { data: existing, error: lookupError } = await existingRequest.maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        const { error } = await supabase.from("spending_budgets").update({ monthly_limit: monthlyLimit }).eq("id", existing.id);
        if (error) throw error;
        return;
      }
      const row = {
        group_id: groupId ?? null,
        user_id: groupId ? null : userId,
        category,
        monthly_limit: monthlyLimit,
      };
      const { error } = await supabase.from("spending_budgets").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      setAmount("");
      toast.success("Monthly budget saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("spending_budgets").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      toast.success("Budget removed");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00Z`));

  return (
    <section className="border-b pb-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold">Monthly budgets</h2>
          <p className="text-sm text-muted-foreground">Spending in {monthLabel}</p>
        </div>
        {groupId && <span className="text-xs font-medium text-primary">Shared with this family group</span>}
      </div>

      <form
        className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <select aria-label="Budget category" value={category} onChange={(event) => setCategory(event.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm">
          {CATEGORIES.expense.map((item) => <option key={item}>{item}</option>)}
        </select>
        <Input aria-label="Monthly budget limit" type="number" min="0.01" step="any" placeholder="Monthly limit (₹)" value={amount} onChange={(event) => setAmount(event.target.value)} />
        <Button type="submit" disabled={save.isPending || !amount}>{save.isPending ? "Saving…" : "Save budget"}</Button>
      </form>

      {budgetsQuery.isLoading ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading budgets…</p>
      ) : budgetsQuery.isError ? (
        <p role="alert" className="mt-4 text-sm text-destructive">Budgets could not be loaded.</p>
      ) : budgets.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No budgets set for this view yet.</p>
      ) : (
        <ul className="mt-2 divide-y">
          {budgets.map((budget) => {
            const limit = Number(budget.monthly_limit);
            const spent = categoryExpenseTotal(entries, budget.category);
            const status = budgetAlertStatus(spent, limit);
            const percent = limit > 0 ? Math.round((spent / limit) * 100) : 0;
            const alertText = status === "over"
              ? `Over by ${inr(spent - limit)} in ${monthLabel}.`
              : status === "reached"
                ? `The monthly limit has been reached in ${monthLabel}.`
                : `${percent}% used — ${inr(Math.max(0, limit - spent))} left.`;
            return (
              <li key={budget.id} className="py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <h3 className="font-medium">{budget.category}</h3>
                      <p className="text-sm tabular-nums">
                        <PrivateValue><span className={status === "over" || status === "reached" ? "font-semibold text-expense" : "font-medium"}>{inr(spent)}</span>
                        <span className="text-muted-foreground"> of {inr(limit)}</span></PrivateValue>
                      </p>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <Progress
                        value={Math.min(100, Math.max(0, (spent / limit) * 100))}
                        aria-label={`${budget.category} budget used`}
                        className={status === "normal" ? "" : "[&>div]:bg-expense"}
                      />
                      <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{percent}%</span>
                    </div>
                    {status !== "normal" && (
                      <div role="alert" aria-live="polite" className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${status === "approaching" ? "border-expense/30 bg-expense/10 text-expense" : "border-destructive/30 bg-destructive/10 text-destructive"}`}>
                        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                        <p>
                          <span className="font-semibold">{status === "over" ? "Over budget" : status === "reached" ? "Limit reached" : "Nearing your limit"}</span>
                          <span className="ml-1"><PrivateValue>{alertText}</PrivateValue></span>
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${budget.category} budget`} title="Edit budget" onClick={() => { setCategory(budget.category); setAmount(String(limit)); }}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${budget.category} budget`} title="Remove budget" disabled={remove.isPending} onClick={() => remove.mutate(budget.id)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function CategoryBars({ entries, title = "Where the money went" }: { entries: Entry[]; title?: string }) {
  const map = new Map<string, number>();
  for (const e of entries) if (e.kind === "expense") map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount));
  const rows = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const max = rows[0]?.[1] ?? 1;
  return (
    <div className="min-w-0 border-t pt-4">
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No expenses this month yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map(([cat, amt]) => (
            <li key={cat}>
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span>{cat}</span>
                <span className="font-medium"><PrivateValue>{inr(amt)}</PrivateValue></span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-muted">
                <div className="h-2 rounded-full bg-expense" style={{ width: `${(amt / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BusinessSummaryCards({ entries }: { entries: Entry[] }) {
  const { sales, purchases, operating, profit } = businessProfit(entries);
  const items = [
    { label: "Total Sales", value: sales, icon: TrendingUp, cls: "text-income" },
    { label: "Inventory Cost", value: purchases, icon: TrendingDown, cls: "text-expense" },
    { label: "Operating Expenses", value: operating, icon: Wallet, cls: "text-expense" },
    { label: "Estimated Profit", value: profit, icon: Wallet, cls: profit >= 0 ? "text-income" : "text-expense" },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-2xl border bg-card p-5 shadow-soft">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <i.icon className="size-4" /> {i.label}
          </div>
          <div className={`mt-2 break-words font-display text-2xl font-semibold ${i.cls}`}><PrivateValue>{inr(i.value)}</PrivateValue></div>
        </div>
      ))}
    </div>
  );
}

const CATEGORIES = {
  income: ["Salary", "Bonus", "Freelance", "Interest", "Rental income", "Refund", "Income"],
  expense: ["EMI", "Loan", "Rent", "Groceries", "Bills", "Transport", "Education", "Health", "Insurance", "Food", "Shopping", "Entertainment", "Other"],
};

const BUSINESS_CATEGORIES = {
  income: ["Daily Sales", "Bulk Sales", "Online Orders", "Other Income"],
  expense: ["Inventory Purchase", "Supplier Payment", "Rent", "Electricity/Water", "Staff Wages", "Transport/Delivery", "Packaging", "Marketing", "Equipment", "Other Expense"],
};

type EditDraft = {
  id: string;
  kind: "income" | "expense";
  amount: string;
  category: string;
  note: string;
  entry_date: string;
  groupIds: string[];
};

type RecurringEntry = {
  id: string;
  kind: string;
  amount: number;
  category: string;
  note: string;
  shared: boolean;
  day_of_month: number;
  starts_on: string;
  active: boolean;
};

export function firstMonthlyOccurrence(day: number, now = new Date()) {
  if (!Number.isInteger(day) || day < 1 || day > 28) {
    throw new RangeError("Choose a day from 1 to 28");
  }
  const monthOffset = now.getUTCDate() > day ? 1 : 0;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, day))
    .toISOString()
    .slice(0, 10);
}

function useSaveEntries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ rows, groupIds }: { rows: (ParsedEntry & { entry_date: string })[]; groupIds: string[] }) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Please sign in again");
      const { data, error } = await supabase.from("entries")
        .insert(rows.map(({ kind, amount, category, note, entry_date }) => ({ kind, amount, category, note, entry_date, user_id: u.user.id, shared: groupIds.length > 0 }))).select("id");
      if (error) throw error;
      if (groupIds.length && data?.length) {
        const { error: ge } = await supabase.from("entry_groups")
          .insert(data.flatMap((d) => groupIds.map((group_id) => ({ entry_id: d.id, group_id }))));
        if (ge) throw ge;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["entries"] }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function EntryForm({ defaultKind = "expense", defaultCategory = "Other" }: { defaultKind?: "income" | "expense"; defaultCategory?: string }) {
  const [kind, setKind] = useState<"income" | "expense">(defaultKind);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(defaultCategory);
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const save = useSaveEntries();

  const categories = kind === "income" ? CATEGORIES.income : CATEGORIES.expense;

  return (
    <form
      className="min-w-0 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(amount);
        if (!(n > 0)) { toast.error("Enter an amount above 0"); return; }
        save.mutate({ rows: [{ kind, amount: n, category, note, entry_date: date }], groupIds }, {
          onSuccess: () => {
            setAmount("");
            setNote("");
            toast.success("Saved");
          },
        });
      }}
    >
      <h3 className="font-display text-lg font-semibold">Add manually</h3>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(["expense", "income"] as const).map((k) => (
          <Button
            key={k}
            type="button"
            onClick={() => {
              setKind(k);
              setCategory(k === "income" ? "Salary" : "Other");
            }}
            className={`rounded-lg py-2 text-sm font-medium capitalize ${kind === k ? "bg-card shadow-soft" : "text-muted-foreground"}`}
          >
            {k}
          </Button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Input aria-label="Amount" type="number" inputMode="decimal" placeholder="Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm">
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <Input aria-label="Note" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <Input aria-label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <GroupPicker value={groupIds} onChange={setGroupIds} />
      <Button className="mt-3 w-full" disabled={save.isPending}>Save entry</Button>
    </form>
  );
}

type SR = { start: () => void; stop: () => void; lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export function VoicePanel({ defaultGroupId, mode = "personal", compact = false }: { defaultGroupId?: string; mode?: VoiceMode; compact?: boolean }) {
  const [groupIds, setGroupIds] = useState<string[]>(defaultGroupId ? [defaultGroupId] : []);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const recRef = useRef<SR | null>(null);
  const save = useSaveEntries();
  const [edits, setEdits] = useState<Record<number, Partial<ParsedEntry>>>({});
  const parsed = parseVoiceText(text, mode).map((p, i) => ({ ...p, ...edits[i] }));
  useEffect(() => setEdits({}), [text]);
  const cats = mode === "business" ? BUSINESS_CATEGORIES : CATEGORIES;
  const editAt = (i: number, patch: Partial<ParsedEntry>) => setEdits((prev) => ({ ...prev, [i]: { ...prev[i], ...patch } }));

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    if (!w["SpeechRecognition"] && !w["webkitSpeechRecognition"]) setSupported(false);
    return () => { recRef.current?.stop(); };
  }, []);

  function toggle() {
    if (listening) { recRef.current?.stop(); return; }
    const w = window as unknown as Record<string, new () => SR>;
    const Ctor = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.continuous = false;
    const seenFinals = new Set<string>();
    rec.onresult = (e) => {
      const fresh = collectNewFinalSpeechText(
        Array.from(e.results, (result) => ({
          transcript: result[0]?.transcript ?? "",
          isFinal: result.isFinal,
        })),
        e.resultIndex,
        seenFinals,
      );
      if (fresh.length > 0) {
        setText((prev) => [prev.trim(), ...fresh].filter(Boolean).join(". "));
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      toast.error("Couldn't hear you. Check microphone permission.");
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
  }

  return (
    <div className={compact ? "grid items-start gap-4 py-2 sm:grid-cols-[12rem_minmax(0,1fr)]" : "min-w-0 rounded-lg border bg-accent/40 p-4 shadow-soft"}>
      <div className={compact ? "grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3 sm:block" : ""}>
      {!compact && <h3 className="text-center font-display text-lg font-semibold">Say it</h3>}
      {!compact && <p className="mt-1 text-center text-sm text-muted-foreground">
        {mode === "business"
          ? 'e.g. "Sold 3000 rupees, paid supplier 500"'
          : 'e.g. "Salary 50,000 and paid EMI 10,000"'}
      </p>}
      <div className="mt-2 flex justify-center">
        <div className="relative">
          {listening && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-destructive/25" />}
          <Button
            type="button"
            onClick={toggle}
            disabled={!supported}
            aria-label={listening ? "Stop speaking" : "Speak your entry"}
            aria-pressed={listening}
            className={`relative grid size-24 place-items-center rounded-full p-0 text-primary-foreground shadow-soft transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-10 ${
              listening ? "bg-destructive hover:bg-destructive/90" : "bg-primary hover:bg-primary/90"
            }`}
          >
            {listening ? <MicOff className="size-10" /> : <Mic className="size-10" />}
          </Button>
        </div>
      </div>
      <p className={`mt-3 text-center text-sm font-medium ${listening ? "text-destructive" : "text-muted-foreground"}`}>
        {listening
          ? "Listening… tap the mic to stop"
          : supported
            ? "Tap the mic and speak your entry"
            : "Voice isn't supported in this browser. Try Chrome, or type below."}
      </p>
      </div>
      <div className="min-w-0">
      <textarea
        aria-label="Spoken text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Your words appear here. You can also type."
        className="mt-3 min-h-20 w-full rounded-md border bg-background p-3 text-sm sm:mt-0"
      />
      {parsed.length > 0 && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted-foreground">Check and fix anything misheard before saving.</p>
          {parsed.map((p, i) => (
            <div key={i} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)_7rem]">
              <Button
                type="button"
                aria-label={`Switch entry ${i + 1} between income and expense`}
                onClick={() => {
                  const kind = p.kind === "income" ? "expense" : "income";
                  editAt(i, { kind, category: (kind === "income" ? cats.income[0] : cats.expense[cats.expense.length - 1]) ?? "Other" });
                }}
                className={`rounded px-1.5 py-0.5 text-xs font-medium ${p.kind === "income" ? "bg-income/15 text-income" : "bg-expense/15 text-expense"}`}
              >
                {p.kind}
              </Button>
              <div className="flex min-w-0 items-center gap-1.5">
                <select
                  aria-label={`Category for entry ${i + 1}`}
                  value={p.category}
                  onChange={(e) => editAt(i, { category: e.target.value })}
                  className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm"
                >
                  {[...new Set([p.category, ...cats[p.kind]])].map((c) => <option key={c}>{c}</option>)}
                </select>
                {p.payment && <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">{p.payment}</span>}
              </div>
              <Input
                aria-label={`Amount for entry ${i + 1}`}
                type="number"
                inputMode="decimal"
                className="col-span-2 h-11 text-right sm:col-span-1 sm:h-9"
                value={p.amount}
                onChange={(e) => editAt(i, { amount: Number(e.target.value) })}
              />
            </div>
          ))}
          <GroupPicker value={groupIds} onChange={setGroupIds} className="" />
          <Button
            className="w-full"
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                {
                  rows: parsed.filter((p) => p.amount > 0).map(({ payment, ...p }) => ({
                    ...p,
                    note: payment ? `${payment} · ${p.note}` : p.note,
                    entry_date: new Date().toISOString().slice(0, 10),
                  })),
                  groupIds,
                },
                { onSuccess: () => { setText(""); toast.success(`Saved ${parsed.length} entries`); } },
              )
            }
          >
            Save {parsed.length} {parsed.length === 1 ? "entry" : "entries"}
          </Button>
        </div>
      )}
      </div>
    </div>
  );
}

export function RecurringEntries({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Other");
  const [note, setNote] = useState("");
  const [day, setDay] = useState("1");
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const myGroups = useMyGroups();
  const queryKey = ["recurring-entries", userId];
  const recurring = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase.from("recurring_entries").select("*, recurring_entry_groups(group_id)").order("day_of_month");
      if (error) throw error;
      return data as (RecurringEntry & { recurring_entry_groups: { group_id: string }[] })[];
    },
  });
  const create = useMutation({
    mutationFn: async () => {
      const value = Number(amount);
      const recurringDay = Number(day);
      if (!(value > 0)) throw new Error("Enter an amount above 0");
      const startsOn = firstMonthlyOccurrence(recurringDay);
      const { data: created, error } = await supabase.from("recurring_entries").insert({
        user_id: userId,
        kind,
        amount: value,
        category,
        note,
        shared: groupIds.length > 0,
        day_of_month: recurringDay,
        starts_on: startsOn,
      }).select("id").single();
      if (error) throw error;
      if (groupIds.length) {
        const { error: ge } = await supabase.from("recurring_entry_groups")
          .insert(groupIds.map((group_id) => ({ recurring_id: created.id, group_id })));
        if (ge) throw ge;
      }
      await supabase.rpc("generate_due_recurring_entries");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey });
      void qc.invalidateQueries({ queryKey: ["entries"] });
      setAmount("");
      setNote("");
      toast.success("Monthly entry set up");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from("recurring_entries").update({ active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey }),
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("recurring_entries").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey });
      toast.success("Monthly entry removed");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const firstDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(`${firstMonthlyOccurrence(Number(day))}T00:00:00Z`));

  return (
    <section className="min-w-0 border-t pt-5">
      <div className="flex items-center gap-2">
        <CalendarDays aria-hidden="true" className="size-5 text-primary" />
        <h2 className="font-display text-lg font-semibold">Monthly automatic entries</h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Set salary, EMI, rent, or another item to be recorded each month.</p>
      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate();
        }}
      >
        <div className="flex gap-2">
          {(["expense", "income"] as const).map((entryKind) => (
            <Button
              key={entryKind}
              type="button"
              size="sm"
              variant={kind === entryKind ? "default" : "outline"}
              onClick={() => {
                setKind(entryKind);
                setCategory(entryKind === "income" ? "Salary" : "Other");
              }}
            >
              {entryKind === "income" ? "Income" : "Expense"}
            </Button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input aria-label="Recurring amount" type="number" min="0.01" step="any" placeholder="Amount (₹)" value={amount} onChange={(event) => setAmount(event.target.value)} />
          <select aria-label="Recurring category" value={category} onChange={(event) => setCategory(event.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm">
            {CATEGORIES[kind].map((item) => <option key={item}>{item}</option>)}
          </select>
          <Input aria-label="Recurring note" placeholder="Note (optional)" value={note} onChange={(event) => setNote(event.target.value)} />
          <select aria-label="Day of month" value={day} onChange={(event) => setDay(event.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm">
            {Array.from({ length: 28 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>Day {value}</option>
            ))}
          </select>
        </div>
        <GroupPicker value={groupIds} onChange={setGroupIds} className="" />
        <p className="text-xs text-muted-foreground">First entry: {firstDate}. Future entries use this day each month.</p>
        <Button type="submit" disabled={create.isPending || !amount}>Add monthly entry</Button>
      </form>

      <div className="mt-5 border-t pt-4">
        <h3 className="text-sm font-semibold">Your monthly entries</h3>
        {recurring.isLoading ? (
          <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
        ) : recurring.isError ? (
          <p className="mt-2 text-sm text-destructive">Monthly entries could not be loaded.</p>
        ) : recurring.data?.length ? (
          <ul className="mt-2 divide-y">
            {recurring.data.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="font-medium">
                    {item.category} · <PrivateValue>{item.kind === "income" ? "+" : "−"}{inr(Number(item.amount))}</PrivateValue>
                    <span className="ml-2 text-xs text-muted-foreground">{groupLabel(item.recurring_entry_groups.map((g) => g.group_id), myGroups.data ?? [])}</span>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Day {item.day_of_month} each month · {item.active ? "Active" : "Paused"}{item.note && <> · <PrivateValue>{item.note}</PrivateValue></>}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${item.active ? "Pause" : "Resume"} ${item.category}`}
                    title={`${item.active ? "Pause" : "Resume"} monthly entry`}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate({ id: item.id, active: !item.active })}
                  >
                    {item.active ? <Pause className="size-4" /> : <Play className="size-4" />}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${item.category} monthly entry`}
                    title="Delete monthly entry"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(item.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No monthly entries yet.</p>
        )}
      </div>
    </section>
  );
}

export function EntryList({ entries, meId, names }: { entries: Entry[]; meId: string; names?: Record<string, string> }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<EditDraft | null>(null);
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("entries").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["entries"] }),
  });
  const edit = useMutation({
    mutationFn: async (draft: EditDraft) => {
      const { error } = await supabase.from("entries").update({
        kind: draft.kind,
        amount: Number(draft.amount),
        category: draft.category,
        note: draft.note,
        entry_date: draft.entry_date,
      }).eq("id", draft.id);
      if (error) throw error;
      await setEntryGroups(draft.id, draft.groupIds);
    },
    onSuccess: () => {
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["entries"] });
      toast.success("Entry updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const myGroups = useMyGroups();
  const groupsMut = useMutation({
    mutationFn: async ({ id, groupIds }: { id: string; groupIds: string[] }) => setEntryGroups(id, groupIds),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["entries"] }),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="min-w-0 border-t pt-4">
      <h3 className="font-display text-lg font-semibold">Entries</h3>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nothing added for this month.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {entries.map((e) => (
            <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {e.category}
                  {names && <span className="ml-2 text-xs text-muted-foreground">· {names[e.user_id] ?? "Member"}</span>}
                </div>
                <div className="truncate text-xs text-muted-foreground">{e.entry_date}{e.note && <> · <PrivateValue>{e.note}</PrivateValue></>}</div>
              </div>
              <span className={`text-sm font-semibold ${e.kind === "income" ? "text-income" : "text-expense"}`}>
                <PrivateValue>{e.kind === "income" ? "+" : "−"}{inr(Number(e.amount))}</PrivateValue>
              </span>
              <div className="col-span-2 flex flex-wrap items-center justify-end gap-1 sm:col-span-1">
                {e.user_id === meId && !names && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="ghost"
                        type="button"
                        title="Choose which family groups see this entry"
                        className={`max-w-32 truncate rounded-full px-2 py-0.5 text-xs font-medium ${e.entry_groups?.length ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}
                      >
                        {groupLabel((e.entry_groups ?? []).map((g) => g.group_id), myGroups.data ?? [])}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64">
                      <GroupPicker
                        className=""
                        value={(e.entry_groups ?? []).map((g) => g.group_id)}
                        onChange={(groupIds) => groupsMut.mutate({ id: e.id, groupIds })}
                      />
                    </PopoverContent>
                  </Popover>
                )}
                {e.user_id === meId && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Edit entry"
                      title="Edit entry"
                      onClick={() => setEditing({
                        id: e.id,
                        kind: e.kind === "income" ? "income" : "expense",
                        amount: String(e.amount),
                        category: e.category,
                        note: e.note,
                        entry_date: e.entry_date,
                        groupIds: (e.entry_groups ?? []).map((g) => g.group_id),
                      })}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label="Delete entry" onClick={() => del.mutate(e.id)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </>
                )}
              </div>
              {editing?.id === e.id && (
                <form
                  className="col-span-full grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!(Number(editing.amount) > 0)) {
                      toast.error("Enter an amount above 0");
                      return;
                    }
                    edit.mutate(editing);
                  }}
                >
                  <select
                    aria-label="Edit type"
                    value={editing.kind}
                    onChange={(event) => {
                      const kind = event.target.value === "income" ? "income" : "expense";
                      setEditing((current) => current ? { ...current, kind, category: kind === "income" ? "Salary" : "Other" } : current);
                    }}
                    className="h-9 rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                  <Input aria-label="Edit amount" type="number" min="0.01" step="any" value={editing.amount} onChange={(event) => setEditing({ ...editing, amount: event.target.value })} />
                  <select aria-label="Edit category" value={editing.category} onChange={(event) => setEditing({ ...editing, category: event.target.value })} className="h-9 rounded-md border bg-background px-3 text-sm">
                    {CATEGORIES[editing.kind].map((category) => <option key={category}>{category}</option>)}
                  </select>
                  <Input aria-label="Edit note" value={editing.note} onChange={(event) => setEditing({ ...editing, note: event.target.value })} />
                  <Input aria-label="Edit date" type="date" value={editing.entry_date} onChange={(event) => setEditing({ ...editing, entry_date: event.target.value })} />
                  {!names && (
                    <div className="sm:col-span-2 lg:col-span-3">
                      <GroupPicker className="" value={editing.groupIds} onChange={(groupIds) => setEditing({ ...editing, groupIds })} />
                    </div>
                  )}
                  <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
                    <Button type="submit" disabled={edit.isPending}>Save changes</Button>
                    <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MonthPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Input aria-label="Month" type="month" value={value} onChange={(e) => onChange(e.target.value || thisMonth())} className="w-48" />;
}

export function groupLabel(ids: string[], groups: Group[]) {
  const known = groups.filter((g) => ids.includes(g.id));
  if (known.length === 0) return "Personal";
  if (known.length === 1) return known[0]?.name ?? "Personal";
  return `${known.length} groups`;
}

export function QueryPanel({
  entries,
  memberNames,
  userId,
  groupId,
  mode = "personal",
}: {
  entries: Entry[];
  memberNames?: Record<string, string>;
  userId?: string;
  groupId?: string;
  mode?: "personal" | "business" | "family";
}) {
  const analytics = useMonthlyAnalytics(userId, groupId);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SR | null>(null);

  async function ask() {
    if (!question.trim()) return;
    setLoading(true);
    setAnswer(null);
    try {
      const { parseQuery, answerQuery } = await import("@/lib/query-parser");
      const intent = parseQuery(question, mode);
      const result = userId ? await analytics.refetch() : null;
      if (result?.isError) throw new Error("Monthly analytics could not be loaded. Please try again.");
      let questionEntries = entries;
      const aggregateAnswer = ["monthly_summary", "monthly_history", "monthly_comparison", "total_savings", "total_income", "total_spent"].includes(intent.type) && !("category" in intent && intent.category) && intent.type !== "unknown" && (intent.period === "month" || intent.period === "last_month" || intent.month);
      if (userId && intent.type !== "unknown" && !aggregateAnswer) {
        const now = new Date();
        const targetMonth = intent.month ?? (intent.period === "last_month" ? previousMonth(thisMonth()) : thisMonth());
        let { start, end } = monthRange(targetMonth);
        if (!intent.month && ["today", "week", "year"].includes(intent.period)) {
          end = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
          start = intent.period === "year" ? `${now.getFullYear()}-01-01` : intent.period === "week" ? new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10) : now.toISOString().slice(0, 10);
        }
        questionEntries = [];
        for (let offset = 0; ; ) {
          let query = supabase.from("entries").select(groupId ? "*, entry_groups!inner(group_id)" : "*").gte("entry_date", start).lt("entry_date", end).order("entry_date").order("id").range(offset, offset + 499);
          query = groupId ? query.eq("entry_groups.group_id", groupId) : query.eq("user_id", userId);
          const { data, error } = await query;
          if (error) throw error;
          if (!data?.length) break;
          questionEntries.push(...data as unknown as Entry[]);
          offset += data.length;
        }
      }
      const response = answerQuery(intent, questionEntries, { ...(memberNames ? { memberNames } : {}), ...(result?.data ? { monthlySummaries: result.data } : {}), mode });
      setAnswer(response);
    } catch {
      setAnswer("Your analytics could not be loaded. Please try again.");
    }
    setLoading(false);
  }

  function toggleMic() {
    const w = window as unknown as Record<string, (new () => SR) | undefined>;
    const Ctor = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const transcript = e.results[e.resultIndex]?.[0]?.transcript;
      if (transcript) setQuestion(transcript);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setQuestion((q) => q.trim() ? q : "Voice recognition failed. Try typing.");
    };
    if (listening) {
      rec.stop();
      setListening(false);
    } else {
      rec.start();
      setListening(true);
      recRef.current = rec;
    }
  }

  const examples = mode === "business"
    ? ['"What is my shop\'s profit today?"', '"How much did I sell this week?"', '"Show me expense breakdown this month"']
    : mode === "family"
    ? ['"How much did we spend this week?"', '"What did John spend on groceries?"', '"Show family spending by category"']
    : ['"Show current month analytics"', '"Show last month analytics"', '"Show every month analytics"'];

  return (
    <div className="min-w-0 border-t pt-4">
      <h3 className="font-display text-lg font-semibold">Ask your money</h3>
      <p className="mt-1 text-sm text-muted-foreground">Type or speak a question. Ask for current month, last month, savings, or every month’s analytics.</p>
      <div className="mt-3 flex gap-2">
  <div className="relative min-w-0 flex-grow">
    <Input
      aria-label="Question"
      placeholder="e.g. How much did I spend on groceries this week?"
      value={question}
      onChange={(e) => setQuestion(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && ask()}
      className="w-full pr-12"
    />
    <button
      type="button"
      onClick={toggleMic}
      aria-label={listening ? "Stop speaking" : "Speak your question"}
      aria-pressed={listening}
      className={`absolute right-1 top-1 size-9 rounded-full flex items-center justify-center transition duration-200 ${
        listening ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"
      }`}
    >
      {listening ? <Mic className="size-4" /> : <MicOff className="size-4" />}
    </button>
  </div>
  <Button onClick={ask} disabled={loading || !question.trim()}>
    {loading ? "Thinking…" : "Ask"}
  </Button>
</div>
      {listening && <p className="mt-1 text-xs text-destructive">Listening… speak your question</p>}
      {answer && (
        <div className="mt-4 break-words p-4 rounded-lg bg-accent/30 text-sm whitespace-pre-wrap"><PrivateValue>{answer}</PrivateValue></div>
      )}
      <div className="mt-3 text-xs text-muted-foreground">
        Try: {examples.map((ex, i) => <span key={i} className="mx-1 font-mono">{ex}</span>)}
      </div>
    </div>
  );
}
