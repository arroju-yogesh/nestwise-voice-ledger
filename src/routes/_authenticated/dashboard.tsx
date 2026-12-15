import { MonthlyAnalytics } from "@/components/money/monthly-analytics";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Mic, Pencil, CalendarDays, List, PieChart, Wallet } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PrivateValue } from "@/components/money/privacy";
import { spendingEstimate } from "@/lib/spending-estimate";
import { BudgetPlanner, CategoryBars, EntryForm, EntryList, MonthlyComparison, MonthPicker, QueryPanel, RecurringEntries, SummaryCards, VoicePanel, monthRange, previousMonth, thisMonth, type Entry } from "@/components/money/money";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "My money · Gharkhata" },
      { name: "description", content: "Your personal monthly income and expenses." },
      { property: "og:title", content: "My money · Gharkhata" },
      { property: "og:description", content: "Your personal monthly income and expenses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Personal,
});

function Personal() {
  const { user } = Route.useRouteContext();
  const [month, setMonth] = useState(thisMonth());
  const qc = useQueryClient();
  useEffect(() => {
    // Record any monthly salary/EMI/rent that has come due.
    void supabase.rpc("generate_due_recurring_entries").then(({ data }) => {
      if (data) {
        void qc.invalidateQueries({ queryKey: ["entries"] });
        void qc.invalidateQueries({ queryKey: ["recurring-entries"] });
      }
    });
  }, [qc]);
  const { start, end } = monthRange(month);
  const lastMonth = previousMonth(month);
  const previousRange = monthRange(lastMonth);
  const entriesQuery = useQuery({
    queryKey: ["entries", "me", user.id, month],
    queryFn: async () => {
      const { data, error } = await supabase.from("entries").select("*, entry_groups(group_id)").eq("user_id", user.id)
        .gte("entry_date", start).lt("entry_date", end).order("entry_date", { ascending: false });
      if (error) throw error;
      return data as Entry[];
    },
  });
  const previousQuery = useQuery({
    queryKey: ["entries", "me", user.id, lastMonth],
    queryFn: async () => {
      const { data, error } = await supabase.from("entries").select("*, entry_groups(group_id)").eq("user_id", user.id)
        .gte("entry_date", previousRange.start).lt("entry_date", previousRange.end).order("entry_date", { ascending: false });
      if (error) throw error;
      return data as Entry[];
    },
  });
  const entries = entriesQuery.data ?? [];
  const previousEntries = previousQuery.data ?? [];
  const commitmentsQuery = useQuery({
    queryKey: ["recurring-entries", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("recurring_entries").select("*, recurring_entry_groups(group_id)")
        .eq("user_id", user.id).order("day_of_month");
      if (error) throw error;
      return data;
    },
  });
  const estimate = spendingEstimate(entries, commitmentsQuery.data ?? [], month, new Date());
  const ready = entriesQuery.isSuccess && commitmentsQuery.isSuccess;

  return (
    <div className="dashboard space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">My money</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your month, at a glance.</p>
        </div>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      <section aria-label="Quick entry" className="border-y py-4">
        <Tabs defaultValue="voice">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">Add an entry</h2>
            <TabsList aria-label="Entry method" className="h-11">
              <TabsTrigger value="voice" className="min-h-9 gap-2"><Mic className="size-4" />Voice</TabsTrigger>
              <TabsTrigger value="manual" className="min-h-9 gap-2"><Pencil className="size-4" />Manual</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="voice" forceMount className="data-[state=inactive]:hidden"><VoicePanel compact /></TabsContent>
          <TabsContent value="manual" forceMount className="data-[state=inactive]:hidden"><EntryForm /></TabsContent>
        </Tabs>
      </section>
      <Tabs defaultValue="overview">
        <TabsList aria-label="Dashboard sections" className="grid h-12 w-full grid-cols-3 sm:w-fit">
          <TabsTrigger value="overview" className="min-h-10 gap-2"><PieChart className="size-4" />Overview</TabsTrigger>
          <TabsTrigger value="log" className="min-h-10 gap-2"><List className="size-4" />Daily log</TabsTrigger>
          <TabsTrigger value="planning" className="min-h-10 gap-2"><CalendarDays className="size-4" />Planning</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-5 space-y-5">
          <section aria-label="Daily spending estimate" className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Wallet className="size-4 text-income" />Safe to spend today · estimate</div>
              <p className="mt-2 break-words font-display text-4xl font-semibold text-income">
                {!estimate ? "Current month only" : !ready ? "—" : <PrivateValue>{`₹${estimate.daily.toLocaleString("en-IN")}`}</PrivateValue>}
              </p>
              <p className="mt-2 max-w-lg text-sm text-muted-foreground">
                {entriesQuery.isError || commitmentsQuery.isError ? "Could not load your spending estimate. Please refresh." : !estimate ? "Daily estimates are available for the current month." : !ready ? "Loading your income and commitments…" : estimate.income === 0 ? "No income recorded yet. Add income to calculate your daily estimate." : estimate.available < 0 ? <PrivateValue>Recorded expenses and upcoming commitments exceed your income by ₹{Math.abs(estimate.available).toLocaleString("en-IN")}.</PrivateValue> : <PrivateValue>{estimate.daysRemaining} days left, including today · ₹{estimate.reserved.toLocaleString("en-IN")} reserved for unrecorded monthly commitments.</PrivateValue>}
              </p>
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">Based on recorded income, less recorded expenses and unrecorded monthly commitments. Not your bank balance.</p>
          </section>
          {entriesQuery.isError ? <p role="alert" className="text-destructive">Your entries could not be loaded. Please refresh.</p> : entriesQuery.isPending ? <p className="text-muted-foreground">Loading your month…</p> : <SummaryCards entries={entries} userId={user.id} month={month} />}
          <MonthlyAnalytics userId={user.id} month={month} onMonthChange={setMonth} />
          {entriesQuery.isSuccess && previousQuery.isSuccess && <MonthlyComparison entries={entries} previousEntries={previousEntries} />}
          <div className="grid gap-5 md:grid-cols-2"><CategoryBars entries={entries} /><QueryPanel entries={entries} userId={user.id} mode="personal" /></div>
        </TabsContent>
        <TabsContent value="log" className="mt-5">
          {entriesQuery.isError ? <p role="alert">Your entries could not be loaded.</p> : entriesQuery.isPending ? <p>Loading entries…</p> : <EntryList entries={entries} meId={user.id} />}
        </TabsContent>
        <TabsContent value="planning" forceMount className="mt-5 space-y-5 data-[state=inactive]:hidden">
          <BudgetPlanner entries={entries} userId={user.id} month={month} />
          <RecurringEntries userId={user.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
