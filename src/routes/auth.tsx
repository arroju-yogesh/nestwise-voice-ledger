import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import illustration from "@/assets/login-family.jpg";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in · Gharkhata" },
      { name: "description", content: "Sign in to track your personal and family money." },
      { property: "og:title", content: "Sign in · Gharkhata" },
      { property: "og:description", content: "Sign in to track your personal and family money." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Auth,
});

function Auth() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (mode === "up") {
      const { error } = await supabase.auth.signUp({
        email, password,
        options: { emailRedirectTo: window.location.origin, data: { display_name: name } },
      });
      if (error) toast.error(error.message);
      else setSent(true);
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error(error.message);
      else navigate({ to: "/dashboard" });
    }
    setBusy(false);
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      <div className="hidden bg-accent lg:block">
        <img src={illustration} alt="A mother, father, son and daughter sitting together at home going through their family budget" width={896} height={1344} fetchPriority="high" className="h-full max-h-screen w-full object-cover object-center" />
      </div>
      <div className="flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-center font-display text-4xl font-semibold">Gharkhata</h1>
          <p className="mt-1 text-center text-sm text-primary font-medium">Voice Assisted Finance Manager</p>
        <p className="mt-1 text-center text-sm text-muted-foreground">Track your money, on your own or with your family.</p>
        <div className="mt-6 rounded-2xl border bg-card p-6 shadow-soft">
          {sent ? (
            <p className="text-center text-sm">Check your email to confirm your account, then come back and sign in.</p>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              {mode === "up" && <Input aria-label="Your name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required />}
              <Input aria-label="Email" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <Input aria-label="Password" type="password" placeholder="Password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
              <Button className="w-full" disabled={busy}>{mode === "in" ? "Sign in" : "Create account"}</Button>
              <button type="button" className="w-full text-center text-sm text-muted-foreground hover:text-foreground" onClick={() => setMode(mode === "in" ? "up" : "in")}>
                {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
              </button>
            </form>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
