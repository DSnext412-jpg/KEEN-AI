import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { Loader2, MailCheck, TriangleAlert } from "lucide-react";
import { useAuth } from "../hooks/use-auth";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";

/** Reads a safe internal `?next=` destination, defaulting to the dashboard. */
function readNext(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

/** Landing spot for Supabase email-confirmation links. */
export default function AuthCallback() {
  const { user, loading } = useAuth();
  const [, navigate] = useLocation();
  const [timedOut, setTimedOut] = useState(false);

  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const error =
    search.get("error_description") ||
    hash.get("error_description") ||
    search.get("error") ||
    hash.get("error");

  useEffect(() => {
    if (loading || error) return;
    if (user) navigate(readNext(), { replace: true });
  }, [user, loading, error, navigate]);

  useEffect(() => {
    if (loading || user || error) return;
    const id = window.setTimeout(() => setTimedOut(true), 5000);
    return () => window.clearTimeout(id);
  }, [loading, user, error]);

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2">
        <div className="absolute inset-0 rounded-full bg-foreground/10 blur-[110px]" />
      </div>

      <Card className="relative z-10 w-full max-w-md border-border/70 bg-card/80">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl border border-border/60 bg-foreground/5">
            {error || timedOut ? (
              <TriangleAlert className="h-6 w-6" />
            ) : (
              <MailCheck className="h-6 w-6" />
            )}
          </div>
          <CardTitle className="text-xl">
            {error ? "Verification failed" : timedOut ? "Link not verified" : "Verifying your email"}
          </CardTitle>
          <CardDescription>
            {error
              ? error
              : timedOut
                ? "This confirmation link may have expired or already been used."
                : "One moment while we confirm your account."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!error && !timedOut && (
            <div className="flex items-center justify-center gap-2 py-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking your session…
            </div>
          )}

          {(error || timedOut) && (
            <>
              <p className="text-center text-sm text-muted-foreground">
                Request a fresh link from the sign-in page, then try again.
              </p>
              <div className="flex flex-col gap-2">
                <Link href="/login">
                  <Button variant="glow" className="w-full">Back to sign in</Button>
                </Link>
                <Link href="/">
                  <Button variant="outline" className="w-full">Go to home</Button>
                </Link>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
