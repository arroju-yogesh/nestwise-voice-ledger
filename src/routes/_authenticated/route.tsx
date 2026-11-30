import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: Layout,
});

function Layout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  const tab = "rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground";
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="text-center">
            <span className="font-display text-xl font-semibold">Gharkhata</span>
            <p className="mt-0 text-[10px] text-primary font-medium leading-none">Voice Assisted Finance Manager</p>
          </div>
          <nav className="flex gap-1 rounded-full bg-muted p-1">
            <Link to="/dashboard" className={tab} activeProps={{ className: "bg-card text-foreground shadow-soft" }}>Personal</Link>
            <Link to="/business" className={tab} activeProps={{ className: "bg-card text-foreground shadow-soft" }}>Business</Link>
            <Link to="/family" className={tab} activeProps={{ className: "bg-card text-foreground shadow-soft" }}>Family</Link>
          </nav>
          <Button variant="ghost" size="sm" onClick={signOut}>Sign out</Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
