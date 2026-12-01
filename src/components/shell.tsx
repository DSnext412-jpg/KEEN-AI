import { useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { LayoutDashboard, MessageSquare, User, Settings, LogOut, Menu, X, Database } from "lucide-react";
import { useAuth } from "../hooks/use-auth";
import { apiGet } from "../lib/api";
import { Avatar } from "./ui/avatar";
import { Logo } from "./logo";
import { cn } from "../lib/utils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/chat", label: "Chat", icon: MessageSquare },
  { href: "/data", label: "Data", icon: Database },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface AccountProfile {
  displayName?: string | null;
  avatarUrl?: string | null;
}

function NavLinks({
  location,
  onNavigate,
}: {
  location: string;
  onNavigate: () => void;
}) {
  return (
    <nav className="flex-1 space-y-1 overflow-y-auto p-4">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = location.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
              active
                ? "bg-foreground/10 text-foreground"
                : "text-muted-foreground hover:translate-x-0.5 hover:bg-foreground/5 hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-foreground transition-all duration-300",
                active ? "opacity-100" : "opacity-0 group-hover:opacity-40",
              )}
            />
            <Icon className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function AccountBlock({
  email,
  profile,
  displayName,
  onSignOut,
}: {
  email?: string;
  profile?: AccountProfile;
  displayName?: string;
  onSignOut: () => void;
}) {
  return (
    <div className="border-t border-border/50 p-4">
      <div className="flex items-center gap-3">
        <Avatar
          src={profile?.avatarUrl ?? undefined}
          fallback={profile?.displayName || displayName || email?.charAt(0) || "U"}
          className="ring-1 ring-border"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{email}</p>
          <p className="text-xs text-muted-foreground">Signed in</p>
        </div>
        <button
          onClick={onSignOut}
          className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const mainRef = useRef<HTMLElement>(null);

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => apiGet<AccountProfile>("/user/profile"),
    enabled: !!user?.id,
  });

  // The name entered during sign-up lives in Supabase user metadata until the
  // profile row is first saved, so fall back to it for display.
  const metadataName =
    typeof user?.user_metadata?.display_name === "string" ? user.user_metadata.display_name : undefined;

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;

    const onScroll = () => {
      const max = el.scrollHeight - el.clientHeight;
      setProgress(max > 0 ? el.scrollTop / max : 0);
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Lock background scrolling and close on Escape while the drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;

    const main = mainRef.current;
    const previousBodyOverflow = document.body.style.overflow;
    const previousMainOverflow = main?.style.overflow ?? "";
    document.body.style.overflow = "hidden";
    if (main) main.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      if (main) main.style.overflow = previousMainOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  // Close the drawer when the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [location]);

  return (
    <div className="flex h-dvh overflow-hidden bg-transparent">
      <aside className="relative hidden w-64 shrink-0 flex-col border-r border-border/50 bg-card/30 backdrop-blur-xl md:flex">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-foreground/20 to-transparent" />

        <div className="flex h-16 items-center gap-2 border-b border-border/50 px-6">
          <Logo className="logo-glow h-8 w-8" />
          <span className="font-semibold tracking-tight">KEEN AI</span>
          <span className="ml-auto flex h-1.5 w-1.5 rounded-full bg-foreground/70 animate-pulse" title="Online" />
        </div>

        <NavLinks location={location} onNavigate={() => setMobileOpen(false)} />

        <AccountBlock
          email={user?.email}
          profile={profile}
          displayName={metadataName}
          onSignOut={signOut}
        />
      </aside>

      <header className="fixed left-0 right-0 top-0 z-30 flex h-14 items-center justify-between border-b border-border/50 bg-background/80 px-4 backdrop-blur-xl md:hidden">
        <button
          onClick={() => setMobileOpen(true)}
          className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2">
          <Logo className="logo-glow h-7 w-7" />
          <span className="text-sm font-semibold">KEEN AI</span>
        </div>
        <Avatar
          src={profile?.avatarUrl ?? undefined}
          fallback={profile?.displayName || metadataName || user?.email?.charAt(0) || "U"}
          className="h-8 w-8"
        />
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              key="mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              key="mobile-drawer"
              id="mobile-navigation"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-border/50 bg-card/95 backdrop-blur-xl md:hidden"
            >
              <div className="flex h-16 items-center gap-2 border-b border-border/50 px-4">
                <Logo className="logo-glow h-8 w-8" />
                <span className="font-semibold tracking-tight">KEEN AI</span>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="ml-auto cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Close navigation"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <NavLinks location={location} onNavigate={() => setMobileOpen(false)} />

              <AccountBlock
                email={user?.email}
                profile={profile}
                displayName={metadataName}
                onSignOut={signOut}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main ref={mainRef} className="relative flex-1 overflow-auto pt-14 md:pt-0">
        <div className="sticky top-0 z-30 h-0.5 w-full">
          <div
            className="h-full bg-foreground/70 transition-[width] duration-150 ease-out"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <div className="mx-auto max-w-6xl p-4 sm:p-6">{children}</div>
      </main>
    </div>
  );
}
