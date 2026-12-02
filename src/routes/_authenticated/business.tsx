import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { BusinessSummaryCards, CategoryBars, EntryForm, EntryList, MonthPicker, QueryPanel, RecurringEntries, VoicePanel, inr, monthRange, previousMonth, thisMonth, type Entry } from "@/components/money/money";

export const Route = createFileRoute("/_authenticated/business")({
  head: () => ({
    meta: [
      { title: "Business · VoiceLedger" },
      { name: "description", content: "Track your shop's daily sales, purchases, and estimated profit." },
      { property: "og:title", content: "Business · VoiceLedger" },
      { property: "og:description", content: "Track your shop's daily sales, purchases, and estimated profit." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Business,
});

function Business() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const [month, setMonth] = useState(thisMonth());

  useEffect(() => {
    void supabase.rpc("generate_due_recurring_entries").then(({ data }) => {
      if (data) void qc.invalidateQueries({ queryKey: ["entries"] });
    });
  }, [qc]);

  const { start, end } = monthRange(month);
  const lastMonth = previousMonth(month);
  const previousRange = monthRange(lastMonth);

  const entriesQuery = useQuery({
    queryKey: ["entries", "business", user.id, month],
    queryFn: async () => {
      const { data, error } = await supabase.from("entries").select("*, entry_groups(group_id)").eq("user_id", user.id)
        .gte("entry_date", start).lt("entry_date", end).order("entry_date", { ascending: false });
      if (error) throw error;
      return data as Entry[];
    },
  });

  const previousQuery = useQuery({
    queryKey: ["entries", "business", user.id, lastMonth],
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
          <h1 className="font-display text-3xl font-semibold">My Shop</h1>
          <p className="text-sm text-muted-foreground">Track daily sales, purchases, and estimated profit.</p>
        </div>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      <BusinessSummaryCards entries={entries} />
      {!entriesQuery.isLoading && !previousQuery.isLoading && <MonthlyComparison entries={entries} previousEntries={previousEntries} />}
      <QueryPanel entries={entries} mode="business" />
      <div className="grid gap-5 md:grid-cols-2">
        <VoicePanel mode="business" />
        <EntryForm defaultKind="income" defaultCategory="Daily Sales" />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <CategoryBars entries={entries} title="Business expenses by category" />
        <EntryList entries={entries} meId={user.id} />
      </div>
      <RecurringEntries userId={user.id} />
    </div>
  );
}

import { MonthlyComparison } from "@/components/money/money";