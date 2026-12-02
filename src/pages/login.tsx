import { useEffect, useState, type FormEvent } from "react";
import { useLocation, Link } from "wouter";
import { motion } from "framer-motion";
import { supabase } from "../lib/supabase";
import { useAuth } from "../hooks/use-auth";
import { apiPost, apiUrl } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Logo } from "../components/logo";
import { toast } from "sonner";
import { ArrowLeft, Sparkles, Eye, EyeOff, ShieldCheck } from "lucide-react";

type Mode = "signin" | "signup" | "migrate";
interface SessionPayload { token: string; expiresAt: string; user: { id: string; username: string; displayName: string | null }; }

function readNext(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export default function Login() {
  const [mode, setMode] = useState<Mode>("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [legacyEmail, setLegacyEmail] = useState("");
  const [legacyPassword, setLegacyPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [, navigate] = useLocation();
  const { user, acceptSession } = useAuth();

  useEffect(() => {
    if (user) navigate(readNext(), { replace: true });
  }, [user, navigate]);

  const goBack = () => {
    if (document.referrer) {
      try {
        if (new URL(document.referrer).origin === window.location.origin && window.history.length > 1) {
          window.history.back();
          return;
        }
      } catch { /* Fall back to the landing page. */ }
    }
    navigate("/");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (mode !== "migrate" && !/^[a-zA-Z0-9_.-]{3,24}$/.test(username.trim())) {
      toast.error("Username must be 3–24 characters: letters, numbers, dot, dash or underscore.");
      return;
    }
    if (password.length < 6) {
      toast.error("Choose a password with at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signin") {
        const session = await apiPost<SessionPayload>("/auth/login", { username, password });
        acceptSession(session);
        toast.success("Welcome back.");
        navigate(readNext(), { replace: true });
      } else if (mode === "signup") {
        const session = await apiPost<SessionPayload>("/auth/register", { username, password, displayName });
        acceptSession(session);
        toast.success("Your KEEN AI account is ready.");
        navigate(readNext(), { replace: true });
      } else {
        let legacyToken = "";
        const { data: current } = await supabase.auth.getSession();
        legacyToken = current.session?.access_token ?? "";
        if (!legacyToken) {
          if (!legacyEmail.trim() || !legacyPassword) {
            toast.error("Enter your old account email and password, or sign in to your old account first.");
            return;
          }
          const { data, error } = await supabase.auth.signInWithPassword({
            email: legacyEmail.trim(),
            password: legacyPassword,
          });
          if (error || !data.session) throw error ?? new Error("Could not verify your old account.");
          legacyToken = data.session.access_token;
        }

        const response = await fetch(apiUrl("/auth/link-existing"), {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${legacyToken}` },
          body: JSON.stringify({ username, password, displayName }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not link your existing account.");
        acceptSession(result as SessionPayload);
        await supabase.auth.signOut();
        toast.success("Your old account is now linked. Your saved data is preserved.");
        navigate(readNext(), { replace: true });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setPassword("");
    setLegacyPassword("");
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 pt-16">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2">
        <div className="absolute inset-0 rounded-full bg-foreground/10 blur-[110px]" />
        <div className="hero-orb animate-spin-slow h-full w-full rounded-full opacity-60" />
      </div>
      <button type="button" onClick={goBack} className="absolute left-3 top-3 z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border/60 bg-card/60 px-3 py-2 text-xs font-medium text-muted-foreground backdrop-blur-sm transition-colors hover:border-foreground/30 hover:text-foreground sm:left-4 sm:top-4">
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </button>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: "easeOut" }} className="relative z-10 w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link href="/" className="group flex items-center gap-2">
            <Logo className="logo-glow h-10 w-10 rounded-xl transition-transform duration-300 group-hover:rotate-6 group-hover:scale-105" />
            <span className="text-xl font-bold tracking-tight">KEEN AI</span>
          </Link>
        </div>

        <Card className="border-border/70 bg-card/70">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">
              {mode === "signin" ? "Welcome back" : mode === "signup" ? "Create account" : "Keep your existing data"}
            </CardTitle>
            <CardDescription>
              {mode === "signin" ? "Sign in with your username and password" :
                mode === "signup" ? "Create your KEEN AI username and password" :
                "Link your old Supabase account to keep your chats, notes and profile"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              {mode === "migrate" && (
                <div className="rounded-lg border border-border/60 bg-foreground/[0.03] p-3 text-xs text-muted-foreground">
                  <div className="mb-1 flex items-center gap-2 font-medium text-foreground"><ShieldCheck className="h-4 w-4" /> One-time ownership check</div>
                  If you are already signed in to your old KEEN AI account in this browser, we can use that session. Otherwise, enter your old email and password below. Your new login will not need email.
                </div>
              )}
              {mode === "migrate" && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="legacy-email">Old account email</Label>
                    <Input id="legacy-email" type="email" autoComplete="email" value={legacyEmail} onChange={(e) => setLegacyEmail(e.target.value)} placeholder="Old email address" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="legacy-password">Old account password</Label>
                    <Input id="legacy-password" type="password" autoComplete="current-password" value={legacyPassword} onChange={(e) => setLegacyPassword(e.target.value)} placeholder="Old password" />
                  </div>
                </>
              )}
              <div className="space-y-2">
                <Label htmlFor="username">{mode === "signin" ? "Username" : "New username"}</Label>
                <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. dipak412" minLength={3} maxLength={24} required />
                <p className="text-[11px] text-muted-foreground">3–24 characters. Usernames are not case-sensitive.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{mode === "signin" ? "Password" : "New password"}</Label>
                <div className="relative">
                  <Input id="password" type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" minLength={6} maxLength={128} required className="pr-10" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground" aria-label={showPassword ? "Hide password" : "Show password"}>
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {(mode === "signup" || mode === "migrate") && (
                <div className="space-y-2">
                  <Label htmlFor="display-name">Display name (optional)</Label>
                  <Input id="display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" maxLength={80} />
                </div>
              )}
              <Button type="submit" className="w-full" loading={loading}>
                {mode === "signin" ? "Sign In" : mode === "signup" ? "Create Account" : "Link Existing Account"}
              </Button>
            </form>

            <div className="mt-6 space-y-3 text-center text-sm text-muted-foreground">
              {mode === "signin" ? (
                <>
                  <p>Don't have an account? <button onClick={() => switchMode("signup")} className="cursor-pointer text-foreground underline-offset-4 hover:underline">Sign up</button></p>
                  <button onClick={() => switchMode("migrate")} className="cursor-pointer text-xs underline-offset-4 hover:text-foreground hover:underline">Already have KEEN AI data? Link your old account</button>
                </>
              ) : (
                <p>{mode === "migrate" ? "Already linked?" : "Already have an account?"} <button onClick={() => switchMode("signin")} className="cursor-pointer text-foreground underline-offset-4 hover:underline">Sign in</button></p>
              )}
            </div>
            <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="h-3 w-3" /> Username-based sign-in
            </div>
          </CardContent>
        </Card>
        <p className="mt-6 text-center text-xs text-muted-foreground">Black &amp; white. Zero distraction.</p>
      </motion.div>
    </div>
  );
}
