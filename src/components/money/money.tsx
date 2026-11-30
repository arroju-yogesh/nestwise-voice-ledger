import { useEffect, useRef, useState } from "react";
import { CalendarDays, Mic, MicOff, Pause, Pencil, Play, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { collectNewFinalSpeechText, parseVoiceText, type ParsedEntry } from "@/lib/voice-parse";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type Entry = {
  id: string;
  user_id: string;
  kind: string;
  amount: number;
  category: string;
  note: string;
  entry_date: string;
  shared: boolean;
};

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
      <p className={color}>{message}</p>
    </div>
  );
}

export function SummaryCards({ entries }: { entries: Entry[] }) {
  const t = totals(entries);
  const items = [
    { label: "Total income", value: t.income, icon: TrendingUp, cls: "text-income" },
    { label: "Total expenses", value: t.expense, icon: TrendingDown, cls: "text-expense" },
    { label: "Saved this month", value: t.balance, icon: Wallet, cls: t.balance >= 0 ? "text-foreground" : "text-expense" },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map((i) => (
        <div key={i.label} className="rounded-2xl border bg-card p-5 shadow-soft">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <i.icon className="size-4" /> {i.label}
          </div>
          <div className={`mt-2 font-display text-3xl font-semibold ${i.cls}`}>{inr(i.value)}</div>
        </div>
      ))}
    </div>
  );
}

export function CategoryBars({ entries, title = "Where the money went" }: { entries: Entry[]; title?: string }) {
  const map = new Map<string, number>();
  for (const e of entries) if (e.kind === "expense") map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount));
  const rows = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const max = rows[0]?.[1] ?? 1;
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-soft">
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No expenses this month yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map(([cat, amt]) => (
            <li key={cat}>
              <div className="flex justify-between text-sm">
                <span>{cat}</span>
                <span className="font-medium">{inr(amt)}</span>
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

const CATEGORIES = {
  income: ["Salary", "Bonus", "Freelance", "Interest", "Rental income", "Refund", "Income"],
  expense: ["EMI", "Loan", "Rent", "Groceries", "Bills", "Transport", "Education", "Health", "Insurance", "Food", "Shopping", "Entertainment", "Other"],
};

type EditDraft = {
  id: string;
  kind: "income" | "expense";
  amount: string;
  category: string;
  note: string;
  entry_date: string;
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
    mutationFn: async (rows: (ParsedEntry & { entry_date: string; shared: boolean })[]) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Please sign in again");
      const { error } = await supabase.from("entries").insert(rows.map((r) => ({ ...r, user_id: u.user.id })));
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["entries"] }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function EntryForm() {
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Other");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shared, setShared] = useState(false);
  const save = useSaveEntries();

  return (
    <form
      className="rounded-2xl border bg-card p-5 shadow-soft"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(amount);
        if (!(n > 0)) { toast.error("Enter an amount above 0"); return; }
        save.mutate([{ kind, amount: n, category, note, entry_date: date, shared }], {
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
          <button
            key={k}
            type="button"
            onClick={() => {
              setKind(k);
              setCategory(k === "income" ? "Salary" : "Other");
            }}
            className={`rounded-lg py-2 text-sm font-medium capitalize ${kind === k ? "bg-card shadow-soft" : "text-muted-foreground"}`}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Input aria-label="Amount" type="number" inputMode="decimal" placeholder="Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm">
          {CATEGORIES[kind].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <Input aria-label="Note" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <Input aria-label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <ShareToggle checked={shared} onChange={setShared} />
      <Button className="mt-3 w-full" disabled={save.isPending}>Save entry</Button>
    </form>
  );
}

type SR = { start: () => void; stop: () => void; lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function ShareToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mt-3 flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-primary" />
      Include in family group
    </label>
  );
}

export function VoicePanel({ defaultShared = false }: { defaultShared?: boolean }) {
  const [shared, setShared] = useState(defaultShared);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const recRef = useRef<SR | null>(null);
  const save = useSaveEntries();
  const parsed = parseVoiceText(text);

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    if (!w["SpeechRecognition"] && !w["webkitSpeechRecognition"]) setSupported(false);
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
    <div className="rounded-2xl border bg-accent/40 p-5 shadow-soft">
      <h3 className="text-center font-display text-lg font-semibold">Say it</h3>
      <p className="mt-1 text-center text-sm text-muted-foreground">e.g. "Salary 50,000 and paid EMI 10,000"</p>
      <div className="mt-5 flex justify-center">
        <div className="relative">
          {listening && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-destructive/25" />}
          <button
            type="button"
            onClick={toggle}
            disabled={!supported}
            aria-label={listening ? "Stop speaking" : "Speak your entry"}
            aria-pressed={listening}
            className={`relative grid size-24 place-items-center rounded-full text-primary-foreground shadow-soft transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
              listening ? "bg-destructive hover:bg-destructive/90" : "bg-primary hover:bg-primary/90"
            }`}
          >
            {listening ? <MicOff className="size-10" /> : <Mic className="size-10" />}
          </button>
        </div>
      </div>
      <p className={`mt-3 text-center text-sm font-medium ${listening ? "text-destructive" : "text-muted-foreground"}`}>
        {listening
          ? "Listening… tap the mic to stop"
          : supported
            ? "Tap the mic and speak your entry"
            : "Voice isn't supported in this browser. Try Chrome, or type below."}
      </p>
      <textarea
        aria-label="Spoken text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Your words appear here. You can also type."
        className="mt-3 min-h-20 w-full rounded-md border bg-background p-3 text-sm"
      />
      {parsed.length > 0 && (
        <div className="mt-3 space-y-2">
          {parsed.map((p, i) => (
            <div key={i} className="flex items-center justify-between rounded-lg bg-card px-3 py-2 text-sm">
              <span>
                <span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-medium ${p.kind === "income" ? "bg-income/15 text-income" : "bg-expense/15 text-expense"}`}>
                  {p.kind}
                </span>
                {p.category}
              </span>
              <span className="font-medium">{inr(p.amount)}</span>
            </div>
          ))}
          <ShareToggle checked={shared} onChange={setShared} />
          <Button
            className="w-full"
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                parsed.map((p) => ({ ...p, entry_date: new Date().toISOString().slice(0, 10), shared })),
                { onSuccess: () => { setText(""); toast.success(`Saved ${parsed.length} entries`); } },
              )
            }
          >
            Save {parsed.length} {parsed.length === 1 ? "entry" : "entries"}
          </Button>
        </div>
      )}
    </div>
  );
}

export function RecurringEntries({ userId, defaultShared = false }: { userId: string; defaultShared?: boolean }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Other");
  const [note, setNote] = useState("");
  const [day, setDay] = useState("1");
  const [shared, setShared] = useState(defaultShared);
  const queryKey = ["recurring-entries", userId];
  const recurring = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase.from("recurring_entries").select("*").order("day_of_month");
      if (error) throw error;
      return data as RecurringEntry[];
    },
  });
  const create = useMutation({
    mutationFn: async () => {
      const value = Number(amount);
      const recurringDay = Number(day);
      if (!(value > 0)) throw new Error("Enter an amount above 0");
      const startsOn = firstMonthlyOccurrence(recurringDay);
      const { error } = await supabase.from("recurring_entries").insert({
        user_id: userId,
        kind,
        amount: value,
        category,
        note,
        shared,
        day_of_month: recurringDay,
        starts_on: startsOn,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey });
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
    <section className="rounded-2xl border bg-card p-5 shadow-soft">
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
        <ShareToggle checked={shared} onChange={setShared} />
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
                    {item.category} · {item.kind === "income" ? "+" : "−"}{inr(Number(item.amount))}
                    <span className="ml-2 text-xs text-muted-foreground">{item.shared ? "Family" : "Private"}</span>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Day {item.day_of_month} each month · {item.active ? "Active" : "Paused"}{item.note ? ` · ${item.note}` : ""}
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
    },
    onSuccess: () => {
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["entries"] });
      toast.success("Entry updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async (e: Entry) => {
      const { error } = await supabase.from("entries").update({ shared: !e.shared }).eq("id", e.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["entries"] }),
  });
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-soft">
      <h3 className="font-display text-lg font-semibold">Entries</h3>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nothing added for this month.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {entries.map((e) => (
            <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 py-2.5">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {e.category}
                  {names && <span className="ml-2 text-xs text-muted-foreground">· {names[e.user_id] ?? "Member"}</span>}
                </div>
                <div className="truncate text-xs text-muted-foreground">{e.entry_date}{e.note ? ` · ${e.note}` : ""}</div>
              </div>
              <span className={`text-sm font-semibold ${e.kind === "income" ? "text-income" : "text-expense"}`}>
                {e.kind === "income" ? "+" : "−"}{inr(Number(e.amount))}
              </span>
              <div className="flex items-center justify-end gap-1">
                {e.user_id === meId && !names && (
                  <button
                    onClick={() => toggle.mutate(e)}
                    title={e.shared ? "Shown in family group. Click to keep private." : "Private. Click to include in family group."}
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${e.shared ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}
                  >
                    {e.shared ? "Family" : "Private"}
                  </button>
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
  return <Input aria-label="Month" type="month" value={value} onChange={(e) => onChange(e.target.value || thisMonth())} className="w-44" />;
}
