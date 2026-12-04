import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
      if (data) void qc.invalidateQueries({ queryKey: ["entries"] });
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Gharkhata</h1>
          <p className="mt-0 text-primary font-medium text-sm leading-none">Voice Assisted Finance Manager</p>
          <p className="text-sm text-muted-foreground">Your own income and spending for the month.</p>
        </div>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      <SummaryCards entries={entries} />
      <BudgetPlanner entries={entries} userId={user.id} month={month} />
      {!entriesQuery.isLoading && !previousQuery.isLoading && <MonthlyComparison entries={entries} previousEntries={previousEntries} />}
      <QueryPanel entries={entries} mode="personal" />
      <div className="grid gap-5 md:grid-cols-2">
        <VoicePanel />
        <EntryForm />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <CategoryBars entries={entries} />
        <EntryList entries={entries} meId={user.id} />
      </div>
      <RecurringEntries userId={user.id} />
    </div>
  );
}
