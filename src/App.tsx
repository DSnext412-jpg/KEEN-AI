import { lazy, Suspense } from "react";
import { Route, Switch, Redirect } from "wouter";
import { useAuth } from "./hooks/use-auth";
import { Shell } from "./components/shell";
import { CommandPalette } from "./components/command-palette";
import { AmbientBackground, CursorSpotlight } from "./components/effects";
import Landing from "./pages/landing";
import Login from "./pages/login";
import NotFound from "./pages/not-found";

// Heavier authenticated pages are split so the landing/login bundle stays small.
const Dashboard = lazy(() => import("./pages/dashboard"));
const Chat = lazy(() => import("./pages/chat"));
const Data = lazy(() => import("./pages/data"));
const Settings = lazy(() => import("./pages/settings"));
const Profile = lazy(() => import("./pages/profile"));
const AuthCallback = lazy(() => import("./pages/auth-callback"));

function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex gap-2">
          <span className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "0ms" }} />
          <span className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "150ms" }} />
          <span className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>
      </div>
    );
  }

  // Redirect (not navigate-in-render) so React never mutates history mid-render.
  // Preserve where the user was headed so login can send them back there.
  // Validate the next URL to prevent redirect loops (must start with /, not //, and be a safe path).
  if (!user) {
    const next = window.location.pathname + window.location.search;
    const safeNext = next.startsWith("/") && !next.startsWith("//") && next.length > 1 ? next : "/dashboard";
    const encodedNext = encodeURIComponent(safeNext);
    return <Redirect to={`/login?next=${encodedNext}`} />;
  }

  return (
    <>
      <CommandPalette />
      <Shell>{children}</Shell>
    </>
  );
}

export default function App() {
  return (
    <>
      <AmbientBackground />
      <CursorSpotlight />
      <Suspense fallback={<PageLoader />}>
        <Switch>
          <Route path="/" component={Landing} />
          <Route path="/login" component={Login} />
          <Route path="/auth/callback" component={AuthCallback} />
          <Route path="/dashboard"><ProtectedRoute><Dashboard /></ProtectedRoute></Route>
          <Route path="/chat"><ProtectedRoute><Chat /></ProtectedRoute></Route>
          <Route path="/data"><ProtectedRoute><Data /></ProtectedRoute></Route>
          <Route path="/settings"><ProtectedRoute><Settings /></ProtectedRoute></Route>
          <Route path="/profile"><ProtectedRoute><Profile /></ProtectedRoute></Route>
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </>
  );
}
