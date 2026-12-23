import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const DEMO_EMAIL = "mariannaolivierodesigner+demo@gmail.com";
const DEMO_PASSWORD = "DemoAccesso2026";

const searchSchema = z.object({
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Accesso staff | AURA Clinic" },
      {
        name: "description",
        content:
          "Area riservata al personale di AURA Clinic: gestione pazienti, agenda, lead e documenti.",
      },
      { property: "og:title", content: "Accesso staff | AURA Clinic" },
      { property: "og:description", content: "Area riservata al personale dello studio." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

const credentials = z.object({
  email: z.string().trim().email("Email non valida").max(160),
  password: z.string().min(8, "La password deve avere almeno 8 caratteri").max(72),
});

function AuthPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/auth" });
  const [email, setEmail] = useState(DEMO_EMAIL);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [loading, setLoading] = useState(false);

  const dest = search.redirect && search.redirect.startsWith("/") ? search.redirect : "/admin";

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: dest, replace: true });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        navigate({ to: dest, replace: true });
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [dest, navigate]);

  const submit = async (creds = { email, password }) => {
    const parsed = credentials.safeParse(creds);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]!.message);
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword(parsed.data);
      if (error) throw error;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Accesso non riuscito");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="flex min-h-screen items-center justify-center px-4 py-24">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md"
      >
        <div className="card-aura p-8 md:p-10">
          <p className="eyebrow">Area riservata</p>
          <h1 className="display-md mt-3 text-3xl">Accesso demo al gestionale</h1>
          <div className="mt-6 rounded-xl border border-dashed border-current/30 p-4 text-sm">
            <p className="font-semibold">Accesso demo, non serve registrarsi</p>
            <button
              type="button"
              onClick={() => submit({ email: DEMO_EMAIL, password: DEMO_PASSWORD })}
              disabled={loading}
              className="mt-3 min-h-12 w-full cursor-pointer rounded-xl bg-foreground px-4 py-3 text-base font-semibold text-background disabled:opacity-60"
            >
              {loading ? "Accesso in corso…" : "Entra nella demo"}
            </button>
            <p className="mt-3 opacity-70">Un tocco e sei dentro. Dati di accesso:</p>
            <p className="mt-2 break-all">
              Email: <span className="select-all font-mono">{DEMO_EMAIL}</span>
            </p>
            <p className="mt-1">
              Password: <span className="select-all font-mono">{DEMO_PASSWORD}</span>
            </p>
          </div>

          <div className="mt-6 grid gap-5">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                className="mt-2 h-12 rounded-xl"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                className="mt-2 h-12 rounded-xl"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submit()}
              />
            </div>
          </div>

          <Button
            variant="hero"
            size="pill"
            className="mt-7 w-full"
            disabled={loading}
            onClick={() => submit()}
          >
            {loading ? "Attendi…" : "Accedi"}
          </Button>

          <p className="mt-8 text-xs text-muted-foreground">
            <Link to="/" className="underline underline-offset-4">
              Torna al sito
            </Link>
          </p>
        </div>
      </motion.div>
    </section>
  );
}
