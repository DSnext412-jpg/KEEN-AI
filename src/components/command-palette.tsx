import { useEffect, useState, useRef } from "react";
import { useLocation } from "wouter";
import { useTheme } from "next-themes";
import { AnimatePresence, motion } from "framer-motion";
import { LayoutDashboard, MessageSquare, User, Settings, Sun, Moon, LogOut, Search, Database } from "lucide-react";
import { useAuth } from "../hooks/use-auth";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [, navigate] = useLocation();
  const { theme, setTheme } = useTheme();
  const { signOut } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  const items = [
    {
      group: "Navigation",
      items: [
        { label: "Dashboard", icon: LayoutDashboard, action: () => navigate("/dashboard") },
        { label: "New Chat", icon: MessageSquare, action: () => navigate("/chat") },
        { label: "Data", icon: Database, action: () => navigate("/data") },
        { label: "Profile", icon: User, action: () => navigate("/profile") },
        { label: "Settings", icon: Settings, action: () => navigate("/settings") },
      ],
    },
    {
      group: "Actions",
      items: [
        {
          label: theme === "dark" ? "Light Mode" : "Dark Mode",
          icon: theme === "dark" ? Sun : Moon,
          action: () => setTheme(theme === "dark" ? "light" : "dark"),
        },
        { label: "Sign Out", icon: LogOut, action: () => signOut() },
      ],
    },
  ];

  const filtered = items
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.label.toLowerCase().includes(query.toLowerCase())),
    }))
    .filter((group) => group.items.length > 0);

  const total = filtered.reduce((count, group) => count + group.items.length, 0);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed inset-x-0 top-[20%] z-50 flex justify-center px-4"
          >
            <div className="card-glow w-full max-w-lg overflow-hidden rounded-xl border border-border/70 bg-card/95 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-2 border-b border-border/60 px-4">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Type a command or search..."
                  className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>

              <div className="max-h-64 overflow-y-auto p-2">
                {filtered.length === 0 && (
                  <div className="py-6 text-center text-sm text-muted-foreground">No results found.</div>
                )}
                {filtered.map((group) => (
                  <div key={group.group}>
                    <div className="px-2 py-1.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      {group.group}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.label}
                          onClick={() => run(item.action)}
                          className="flex items-center rounded-lg px-2 py-2 text-sm transition-all duration-150 hover:translate-x-0.5 hover:bg-foreground/5 cursor-pointer"
                        >
                          <Icon className="mr-2 h-4 w-4" /> {item.label}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-border/60 px-3 py-2 text-[11px] text-muted-foreground">
                <span>{total} result{total === 1 ? "" : "s"}</span>
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-border bg-foreground/5 px-1.5 py-0.5 font-mono text-[10px]">ESC</kbd>
                  to close
                </span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
