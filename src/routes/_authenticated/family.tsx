import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CategoryBars, EntryList, MonthlyComparison, MonthPicker, SummaryCards, VoicePanel, inr, monthRange, previousMonth, thisMonth, totals, type Entry } from "@/components/money/money";

export const Route = createFileRoute("/_authenticated/family")({
  head: () => ({
    meta: [
      { title: "Family · Gharkhata" },
      { name: "description", content: "See your family's combined monthly income and spending." },
      { property: "og:title", content: "Family · Gharkhata" },
      { property: "og:description", content: "See your family's combined monthly income and spending." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Family,
});

function Family() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const group = useQuery({
    queryKey: ["group", user.id],
    queryFn: async () => {
      const { data: m } = await supabase.from("group_members").select("group_id").eq("user_id", user.id).limit(1);
      const gid = m?.[0]?.group_id;
      if (!gid) return null;
      const { data: g, error } = await supabase.from("family_groups").select("*").eq("id", gid).single();
      if (error) throw error;
      return g;
    },
  });

  if (group.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!group.data) return <NoGroup onDone={() => qc.invalidateQueries({ queryKey: ["group"] })} />;
  return <GroupView group={group.data} meId={user.id} />;
}

function NoGroup({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("create_family_group", { _name: name });
      if (error) throw error;
    },
    onSuccess: onDone,
    onError: (e: Error) => toast.error(e.message),
  });
  const join = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("join_family_group", { _code: code });
      if (error) throw error;
    },
    onSuccess: onDone,
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="text-center">
        <Users className="mx-auto size-10 text-primary" />
        <h1 className="mt-2 font-display text-3xl font-semibold">Manage money as a family</h1>
        <p className="text-sm text-muted-foreground">Create a group and share the code, or join one with a code you got.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <form className="rounded-2xl border bg-card p-5 shadow-soft" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <h3 className="font-display text-lg font-semibold">Create a group</h3>
          <Input aria-label="Group name" className="mt-3" placeholder="e.g. Sharma family" value={name} onChange={(e) => setName(e.target.value)} />
          <Button className="mt-3 w-full" disabled={!name.trim() || create.isPending}>Create</Button>
        </form>
        <form className="rounded-2xl border bg-card p-5 shadow-soft" onSubmit={(e) => { e.preventDefault(); join.mutate(); }}>
          <h3 className="font-display text-lg font-semibold">Join with a code</h3>
          <Input aria-label="Join code" className="mt-3 uppercase" placeholder="6-letter code" value={code} onChange={(e) => setCode(e.target.value)} />
          <Button className="mt-3 w-full" variant="secondary" disabled={!code.trim() || join.isPending}>Join</Button>
        </form>
      </div>
    </div>
  );
}

function GroupView({ group, meId }: { group: { id: string; name: string; join_code: string }; meId: string }) {
  const [month, setMonth] = useState(thisMonth());
  const { start, end } = monthRange(month);
  const lastMonth = previousMonth(month);
  const previousRange = monthRange(lastMonth);
  const members = useQuery({
    queryKey: ["members", group.id],
    queryFn: async () => {
      const { data: m, error } = await supabase.from("group_members").select("user_id").eq("group_id", group.id);
      if (error) throw error;
      const ids = m.map((x) => x.user_id);
      const { data: p } = await supabase.from("profiles").select("id, display_name").in("id", ids);
      return ids.map((id) => ({ id, name: p?.find((x) => x.id === id)?.display_name || "Member" }));
    },
  });
  const ids = members.data?.map((m) => m.id) ?? [];
  const entriesQuery = useQuery({
    queryKey: ["entries", "group", group.id, month, ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("entries").select("*").in("user_id", ids).eq("shared", true)
        .gte("entry_date", start).lt("entry_date", end).order("entry_date", { ascending: false });
      if (error) throw error;
      return data as Entry[];
    },
  });
  const previousQuery = useQuery({
    queryKey: ["entries", "group", group.id, lastMonth, ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("entries").select("*").in("user_id", ids).eq("shared", true)
        .gte("entry_date", previousRange.start).lt("entry_date", previousRange.end).order("entry_date", { ascending: false });
      if (error) throw error;
      return data as Entry[];
    },
  });
  const entries = entriesQuery.data ?? [];
  const previousEntries = previousQuery.data ?? [];
  const names = Object.fromEntries((members.data ?? []).map((m) => [m.id, m.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">{group.name}</h1>
          <button
            className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            onClick={() => { navigator.clipboard.writeText(group.join_code); toast.success("Code copied"); }}
          >
            Join code: <span className="font-mono font-semibold tracking-widest text-foreground">{group.join_code}</span> <Copy className="size-3.5" />
          </button>
        </div>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      <p className="text-sm text-muted-foreground">Only entries members choose to include in the family group appear here.</p>
      <SummaryCards entries={entries} />
      {!members.isLoading && !entriesQuery.isLoading && !previousQuery.isLoading && <MonthlyComparison entries={entries} previousEntries={previousEntries} />}
      <div className="rounded-2xl border bg-card p-5 shadow-soft">
        <h3 className="font-display text-lg font-semibold">By member</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(members.data ?? []).map((m) => {
            const t = totals(entries.filter((e) => e.user_id === m.id));
            return (
              <div key={m.id} className="rounded-xl bg-muted/60 p-3">
                <div className="font-medium">{m.name}{m.id === meId ? " (you)" : ""}</div>
                <div className="mt-1 flex justify-between text-sm">
                  <span className="text-income">+{inr(t.income)}</span>
                  <span className="text-expense">−{inr(t.expense)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <VoicePanel defaultShared />
        <CategoryBars entries={entries} title="Family spending by category" />
      </div>
      <EntryList entries={entries} meId={meId} names={names} />
    </div>
  );
}
