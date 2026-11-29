import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CategoryBars, EntryForm, EntryList, MonthPicker, SummaryCards, VoicePanel, monthRange, thisMonth, type Entry } from "@/components/money/money";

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
  const { start, end } = monthRange(month);
  const { data: entries = [] } = useQuery({
    queryKey: ["entries", "me", user.id, month],
    queryFn: async () => {
      const { data, error } = await supabase.from("entries").select("*").eq("user_id", user.id)
        .gte("entry_date", start).lt("entry_date", end).order("entry_date", { ascending: false });
      if (error) throw error;
      return data as Entry[];
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">My money</h1>
          <p className="text-sm text-muted-foreground">Your own income and spending for the month.</p>
        </div>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      <SummaryCards entries={entries} />
      <div className="grid gap-5 md:grid-cols-2">
        <VoicePanel />
        <EntryForm />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <CategoryBars entries={entries} />
        <EntryList entries={entries} meId={user.id} />
      </div>
    </div>
  );
}
