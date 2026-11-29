import { useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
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

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const mainRef = useRef<HTMLElement>(null);

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () =>
      apiGet<{ displayName?: string | null; avatarUrl?: string | null }>("/user/profile"),
    enabled: !!user?.id,
  });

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

  return (
    <div className="flex h-screen overflow-hidden bg-transparent">
      <aside className="relative hidden w-64 shrink-0 flex-col border-r border-border/50 bg-card/30 backdrop-blur-xl md:flex">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-foreground/20 to-transparent" />

        <div className="flex h-16 items-center gap-2 border-b border-border/50 px-6">
          <Logo className="logo-glow h-8 w-8" />
          <span className="font-semibold tracking-tight">KEEN AI</span>
          <span className="ml-auto flex h-1.5 w-1.5 rounded-full bg-foreground/70 animate-pulse" title="Online" />
        </div>

        <nav className="flex-1 space-y-1 p-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
                  active
                    ? "bg-foreground/10 text-foreground"
                    : "text-muted-foreground hover:translate-x-0.5 hover:bg-foreground/5 hover:text-foreground",
                )}
                onClick={() => setMobileOpen(false)}
              >
                <span
                  className={cn(
                    "absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-foreground transition-all duration-300",
                    active ? "opacity-100" : "opacity-0 group-hover:opacity-40",
                  )}
                />
                <Icon className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" /> {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border/50 p-4">
          <div className="flex items-center gap-3">
            <Avatar
              src={profile?.avatarUrl ?? undefined}
              fallback={profile?.displayName || user?.email?.charAt(0) || "U"}
              className="ring-1 ring-border"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user?.email}</p>
              <p className="text-xs text-muted-foreground">Signed in</p>
            </div>
            <button
              onClick={signOut}
              className="text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="fixed left-0 right-0 top-0 z-50 flex h-14 items-center justify-between border-b border-border/50 bg-background/80 px-4 backdrop-blur-xl md:hidden">
        <button onClick={() => setMobileOpen(!mobileOpen)} className="text-muted-foreground cursor-pointer">
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <div className="flex items-center gap-2">
          <Logo className="logo-glow h-7 w-7" />
          <span className="text-sm font-semibold">KEEN AI</span>
        </div>
        <Avatar
          src={profile?.avatarUrl ?? undefined}
          fallback={profile?.displayName || user?.email?.charAt(0) || "U"}
          className="h-8 w-8"
        />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden" onClick={() => setMobileOpen(false)}>
          <div
            className="fixed left-0 right-0 top-14 space-y-1 border-b border-border/50 bg-card/95 p-4 backdrop-blur-xl"
            onClick={(event) => event.stopPropagation()}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    active ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:bg-foreground/5",
                  )}
                  onClick={() => setMobileOpen(false)}
                >
                  <span
                    className={cn(
                      "absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-foreground",
                      active ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <Icon className="h-4 w-4" /> {item.label}
                </Link>
              );
            })}
            <button
              onClick={() => {
                signOut();
                setMobileOpen(false);
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/5 cursor-pointer"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
      )}

      <main ref={mainRef} className="relative flex-1 overflow-auto pt-14 md:pt-0">
        <div className="sticky top-0 z-30 h-0.5 w-full">
          <div
            className="h-full bg-foreground/70 transition-[width] duration-150 ease-out"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <div className="mx-auto max-w-6xl p-6">{children}</div>
      </main>
    </div>
  );
}
