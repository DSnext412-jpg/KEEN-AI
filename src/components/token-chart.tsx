import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, X } from "lucide-react";
import { cn } from "../lib/utils";

export interface DayUsage {
  day: string;
  tokens: number;
}

function formatTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return value.toLocaleString();
}

function asDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function shortLabel(day: string): string {
  return asDate(day).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
}

function fullLabel(day: string): string {
  return asDate(day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function Chart({ data, tall }: { data: DayUsage[]; tall?: boolean }) {
  const max = Math.max(1, ...data.map((entry) => entry.tokens));

  return (
    <div>
      <div
        className={cn(
          "flex items-end gap-1.5 pt-6 sm:gap-2",
          tall ? "h-64 sm:h-80" : "h-32",
        )}
      >
        {data.map((entry) => {
          const percent = (entry.tokens / max) * 100;
          return (
            <div key={entry.day} className="group relative flex h-full min-w-0 flex-1 items-end">
              <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] text-foreground opacity-0 transition-opacity group-hover:opacity-100">
                {formatTokens(entry.tokens)}
              </span>
              <div
                className="w-full rounded-t-md bg-foreground/65 transition-colors duration-200 group-hover:bg-foreground"
                style={{ height: `${entry.tokens > 0 ? Math.max(percent, 2) : 1}%` }}
                title={`${fullLabel(entry.day)}: ${entry.tokens.toLocaleString()} tokens`}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-2">
        {data.map((entry) => (
          <span
            key={entry.day}
            className="min-w-0 flex-1 truncate text-center text-[10px] text-muted-foreground"
          >
            {shortLabel(entry.day)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function TokenUsageChart({ data }: { data: DayUsage[] }) {
  const [expanded, setExpanded] = useState(false);
  const total = data.reduce((sum, entry) => sum + entry.tokens, 0);

  useEffect(() => {
    if (!expanded) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [expanded]);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {total > 0 ? `${total.toLocaleString()} tokens in this period` : "No token usage yet"}
        </p>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
          aria-label="Expand chart"
        >
          <Maximize2 className="h-3.5 w-3.5" /> Expand
        </button>
      </div>

      <Chart data={data} />

      <AnimatePresence>
        {expanded && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setExpanded(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Token usage chart"
          >
            <motion.div
              className="w-full max-w-4xl rounded-xl border border-border/60 bg-card p-4 shadow-2xl sm:p-6"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: "spring", stiffness: 280, damping: 26 }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">Token usage</h2>
                  <p className="text-sm text-muted-foreground">
                    Last {data.length} days · {total.toLocaleString()} tokens
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Close chart"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <Chart data={data} tall />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
