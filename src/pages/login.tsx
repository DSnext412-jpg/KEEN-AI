import { useState, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { motion } from "framer-motion";
import { supabase } from "../lib/supabase";
import { useAuth } from "../hooks/use-auth";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Logo } from "../components/logo";
import { toast } from "sonner";
import { ArrowLeft, Sparkles, Eye, EyeOff, MailCheck } from "lucide-react";

/** Reads a safe internal `?next=` destination, defaulting to the dashboard. */
function readNext(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

function describeAuthError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? "");
  if (/invalid login credentials/i.test(message)) return "Incorrect email or password.";
  if (/email not confirmed/i.test(message)) {
    return "Please confirm your email before signing in. Resend the verification email if you need a new link.";
  }
  if (/already registered|already been registered|user already exists/i.test(message)) {
    return "This email is already registered. Try signing in instead.";
  }
  if (/password should be at least|password.*(weak|short|characters)/i.test(message)) {
    return "Password must be at least 6 characters.";
  }
  if (/invalid email|email address is invalid/i.test(message)) {
    return "Enter a valid email address.";
  }
  if (/rate limit|too many requests|after \d+ seconds/i.test(message)) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return message || "Authentication failed. Please try again.";
}

export default function Login() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string; displayName?: string }>({});
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [, navigate] = useLocation();
  const { user } = useAuth();

  useEffect(() => {
    if (user && !pendingEmail) navigate(readNext(), { replace: true });
  }, [user, pendingEmail, navigate]);

  // Surface errors passed back by the verification callback.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get("error_description") || params.get("error");
    if (error) {
      toast.error(error);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((value) => (value > 0 ? value - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const goBack = () => {
    const referrer = document.referrer;
    let safeToGoBack = false;
    if (referrer) {
      try {
        const sameOrigin = new URL(referrer).origin === window.location.origin;
        // Only go back if there's a valid same-origin referrer and history exists
        safeToGoBack = sameOrigin && window.history.length > 1;
      } catch {
        safeToGoBack = false;
      }
    }
    if (safeToGoBack) window.history.back();
    else navigate("/");
  };

  const validate = () => {
    const errors: { email?: string; password?: string; displayName?: string } = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (password.length < 6) {
      errors.password = "Password must be at least 6 characters.";
    }
    if (mode === "signup" && (!displayName || displayName.trim().length < 2)) {
      errors.displayName = "Display name must be at least 2 characters.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!validate()) return;

    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        navigate(readNext(), { replace: true });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { 
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { display_name: displayName || undefined }
          },
        });
        if (error) throw error;

        if (data.session) {
          toast.success("Account created.");
          navigate(readNext(), { replace: true });
        } else {
          setPendingEmail(email.trim());
          toast.success("Account created. Check your email to confirm it.");
        }
      }
    } catch (err) {
      const message = describeAuthError(err);
      if (/confirm your email/i.test(message)) {
        setPendingEmail(email.trim());
      }
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const resendVerification = async () => {
    const target = pendingEmail || email.trim();
    if (!target || resending || cooldown > 0) return;

    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: target,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
      toast.success("Verification email sent. Check your inbox.");
      setCooldown(60);
    } catch (err) {
      toast.error(describeAuthError(err));
    } finally {
      setResending(false);
    }
  };

  const switchMode = (nextMode: "signin" | "signup") => {
    setMode(nextMode);
    setFieldErrors({});
    setPendingEmail(null);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 pt-16">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2">
        <div className="absolute inset-0 rounded-full bg-foreground/10 blur-[110px]" />
        <div className="hero-orb animate-spin-slow h-full w-full rounded-full opacity-60" />
      </div>

      <button
        type="button"
        onClick={goBack}
        className="absolute left-3 top-3 z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border/60 bg-card/60 px-3 py-2 text-xs font-medium text-muted-foreground backdrop-blur-sm transition-colors hover:border-foreground/30 hover:text-foreground sm:left-4 sm:top-4"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </button>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="mb-8 flex justify-center">
          <Link href="/" className="group flex items-center gap-2">
            <Logo className="logo-glow h-10 w-10 rounded-xl transition-transform duration-300 group-hover:rotate-6 group-hover:scale-105" />
            <span className="text-xl font-bold tracking-tight">KEEN AI</span>
          </Link>
        </div>

        {pendingEmail ? (
          <Card className="border-border/70 bg-card/70">
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl border border-border/60 bg-foreground/5">
                <MailCheck className="h-6 w-6" />
              </div>
              <CardTitle className="text-2xl">Verify your email</CardTitle>
              <CardDescription>
                We sent a confirmation link to <span className="font-medium text-foreground">{pendingEmail}</span>.
                Click it to activate your account.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                type="button"
                variant="glow"
                className="w-full"
                loading={resending}
                disabled={cooldown > 0}
                onClick={resendVerification}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend verification email"}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Didn't get it? Check your spam folder, or use a different address below.
              </p>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setPendingEmail(null);
                  setMode("signin");
                  setPassword("");
                }}
              >
                Use a different email
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border/70 bg-card/70">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl">{mode === "signin" ? "Welcome back" : "Create account"}</CardTitle>
              <CardDescription>
                {mode === "signin" ? "Sign in to your command center" : "Start your AI journey"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    aria-invalid={!!fieldErrors.email}
                    aria-describedby={fieldErrors.email ? "email-error" : undefined}
                    className="text-base md:text-sm"
                    required
                  />
                  {fieldErrors.email && (
                    <p id="email-error" className="text-xs text-destructive">{fieldErrors.email}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "signin" ? "current-password" : "new-password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                      }}
                      aria-invalid={!!fieldErrors.password}
                      aria-describedby={fieldErrors.password ? "password-error" : undefined}
                      className="text-base md:text-sm"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p id="password-error" className="text-xs text-destructive">{fieldErrors.password}</p>
                  )}
                </div>
                {mode === "signup" && (
                  <div className="space-y-2">
                    <Label htmlFor="displayName">Display Name</Label>
                    <Input
                      id="displayName"
                      placeholder="Your display name"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (fieldErrors.displayName) setFieldErrors((prev) => ({ ...prev, displayName: undefined }));
                      }}
                      aria-invalid={!!fieldErrors.displayName}
                      aria-describedby={fieldErrors.displayName ? "displayName-error" : undefined}
                      className="text-base md:text-sm"
                    />
                    {fieldErrors.displayName && (
                      <p id="displayName-error" className="text-xs text-destructive">{fieldErrors.displayName}</p>
                    )}
                  </div>
                )}
                <Button type="submit" className="w-full" loading={loading}>
                  {mode === "signin" ? "Sign In" : "Create Account"}
                </Button>
              </form>

              {mode === "signin" && (
                <button
                  type="button"
                  onClick={() => {
                    if (!email.trim()) {
                      toast.error("Enter your email first, then resend the verification link.");
                      return;
                    }
                    setPendingEmail(email.trim());
                  }}
                  className="mt-3 w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline cursor-pointer"
                >
                  Need to verify your email? Resend the link
                </button>
              )}

              <div className="mt-6 text-center text-sm text-muted-foreground">
                {mode === "signin" ? (
                  <>
                    Don't have an account?{" "}
                    <button onClick={() => switchMode("signup")} className="text-foreground underline-offset-4 hover:underline cursor-pointer">
                      Sign up
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button onClick={() => switchMode("signin")} className="text-foreground underline-offset-4 hover:underline cursor-pointer">
                      Sign in
                    </button>
                  </>
                )}
              </div>

              <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="h-3 w-3" /> Powered by Supabase
              </div>
            </CardContent>
          </Card>
        )}

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Black &amp; white. Zero distraction.
        </p>
      </motion.div>
    </div>
  );
}
