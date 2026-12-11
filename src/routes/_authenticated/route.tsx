import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Eye, EyeOff, LogOut } from "lucide-react";
import { MoneyPrivacyProvider, useMoneyPrivacy } from "@/components/money/privacy";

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
  return <MoneyPrivacyProvider><SignedInLayout /></MoneyPrivacyProvider>;
}

function SignedInLayout() {
  const { hidden, toggle } = useMoneyPrivacy();
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  const tab = "flex min-h-11 flex-1 items-center justify-center rounded-md px-3 py-2 text-sm font-medium text-muted-foreground sm:flex-none";
  return (
    <div className="min-h-screen bg-background">
      <header className="app-header sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <span className="font-display text-xl font-semibold">Gharkhata</span>
            <p className="mt-0 text-[10px] text-primary font-medium leading-none">Voice Assisted Finance Manager</p>
          </div>
          <nav aria-label="Main navigation" className="order-3 flex w-full gap-1 rounded-lg bg-muted p-1 sm:order-none sm:w-auto">
            <Link to="/dashboard" className={tab} activeProps={{ className: "bg-card text-foreground shadow-soft" }}>Personal</Link>
            <Link to="/business" className={tab} activeProps={{ className: "bg-card text-foreground shadow-soft" }}>Business</Link>
            <Link to="/family" className={tab} activeProps={{ className: "bg-card text-foreground shadow-soft" }}>Family</Link>
          </nav>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="size-11" onClick={toggle} aria-label={hidden ? "Show amounts" : "Hide amounts"} aria-pressed={hidden} title={hidden ? "Show amounts" : "Hide displayed amounts (entry fields stay visible)"}>{hidden ? <EyeOff /> : <Eye />}</Button>
            <Button variant="ghost" size="icon" className="size-11" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut /></Button>
          </div>
        </div>
      </header>
      <main className="app-main mx-auto min-w-0 max-w-5xl px-4 py-5 sm:py-6">
        <Outlet />
      </main>
    </div>
  );
}
