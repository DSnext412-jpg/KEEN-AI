import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { MessageSquare, FileText, Activity, Gauge, ArrowRight, Sparkles, Command, History } from "lucide-react";
import { useAuth } from "../hooks/use-auth";
import { apiGet } from "../lib/api";
import { AnimatedNumber } from "../components/animated-number";
import { TokenUsageChart, type DayUsage } from "../components/token-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Skeleton } from "../components/ui/skeleton";

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
} as const;

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 100 } },
} as const;

function LiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className="font-mono tabular-nums">
      {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
    </span>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data: stats, isLoading } = useQuery({
    queryKey: ["stats", user?.id],
    queryFn: () =>
      apiGet<{ totalConversations: number; totalMessages: number; totalTokens: number }>(
        "/user/stats",
      ),
    enabled: !!user?.id,
  });

  const { data: usage } = useQuery({
    queryKey: ["token-usage", user?.id],
    queryFn: () => apiGet<{ days: DayUsage[] }>("/user/token-usage?days=7"),
    enabled: !!user?.id,
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const statCards = [
    { title: "Conversations", value: stats?.totalConversations ?? 0, icon: MessageSquare, live: false },
    { title: "Messages", value: stats?.totalMessages ?? 0, icon: FileText, live: false },
    { title: "Tokens Used", value: stats?.totalTokens ?? 0, icon: Gauge, live: false },
    { title: "System Status", value: "Optimal", icon: Activity, live: true },
  ];

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="flex min-h-[calc(100vh-7rem)] flex-col gap-8 md:min-h-[calc(100vh-3.5rem)]"
    >
      <motion.div variants={item} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{greeting}.</h1>
          <p className="mt-1 text-muted-foreground">Your command center is ready.</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-border/60 bg-card/40 px-3 py-1.5 text-xs text-muted-foreground backdrop-blur-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-foreground animate-pulse" />
          <span>Local time</span>
          <LiveClock />
        </div>
      </motion.div>

      <motion.div variants={item} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return isLoading ? (
            <Skeleton key={stat.title} className="h-28 rounded-xl" />
          ) : (
            <Card key={stat.title} className="group">
              <CardContent className="p-6">
                <div className="mb-3 flex items-center justify-between">
                  <div className="rounded-lg bg-foreground/5 p-2 transition-all duration-300 group-hover:scale-110 group-hover:bg-foreground/10">
                    <Icon className="h-5 w-5 text-foreground" />
                  </div>
                  {stat.live && (
                    <Badge variant="success" className="gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-foreground animate-pulse" />
                      Live
                    </Badge>
                  )}
                </div>
                <p className="text-2xl font-bold tabular-nums">
                  {typeof stat.value === "number" ? <AnimatedNumber value={stat.value} /> : stat.value}
                </p>
                <p className="text-xs text-muted-foreground">{stat.title}</p>
              </CardContent>
            </Card>
          );
        })}
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-5 w-5 transition-transform duration-300 group-hover:rotate-12" /> Token Usage
            </CardTitle>
            <CardDescription>Your NVIDIA usage over the last 7 days</CardDescription>
          </CardHeader>
          <CardContent>
            {usage ? (
              <TokenUsageChart data={usage.days} />
            ) : (
              <Skeleton className="h-44 rounded-lg" />
            )}
          </CardContent>
        </Card>
      </motion.div>

      <motion.div variants={item} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="group overflow-hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 transition-transform duration-300 group-hover:rotate-12" /> Start Thinking
            </CardTitle>
            <CardDescription>Begin a new AI-powered conversation</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/chat">
              <Button variant="glow">
                New Conversation <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="group">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Command className="h-5 w-5 transition-transform duration-300 group-hover:scale-110" /> Quick Tips
            </CardTitle>
            <CardDescription>Get the most out of KEEN AI</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p className="flex items-center gap-2">
              <kbd className="rounded border border-border bg-foreground/5 px-1.5 py-0.5 font-mono text-xs">Ctrl+K</kbd>
              Open command palette
            </p>
            <p className="flex items-center gap-2">
              <History className="h-3.5 w-3.5" /> Conversations saved automatically
            </p>
            <p className="flex items-center gap-2">
              <Activity className="h-3.5 w-3.5" /> Real-time AI streaming
            </p>
          </CardContent>
        </Card>
      </motion.div>

      <motion.footer variants={item} className="mt-auto flex justify-center pb-2 pt-4">
        <motion.div
          initial="rest"
          animate="rest"
          whileHover="hover"
          variants={{ rest: { scale: 1 }, hover: { scale: 1.05 } }}
          transition={{ type: "spring", stiffness: 300, damping: 18 }}
          className="group relative inline-flex cursor-default select-none items-center gap-2 rounded-full border border-border/60 bg-card/40 px-4 py-2 text-xs text-muted-foreground backdrop-blur-sm transition-colors hover:border-foreground/30 hover:text-foreground"
          aria-label="Created by Dipak"
        >
          <span className="pointer-events-none absolute -inset-px -z-10 rounded-full bg-foreground/10 opacity-0 blur-md transition-opacity duration-300 group-hover:opacity-100" />

          <motion.span
            variants={{ rest: { rotate: 0, scale: 1 }, hover: { rotate: 180, scale: 1.2 } }}
            transition={{ type: "spring", stiffness: 300, damping: 14 }}
            className="inline-flex"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </motion.span>

          <span>Created by</span>

          <span className="flex items-end font-semibold text-foreground">
            {"Dipak".split("").map((char, index) => (
              <motion.span
                key={`${char}-${index}`}
                variants={{ rest: { y: 0, scale: 1 }, hover: { y: -4, scale: 1.18 } }}
                transition={{ type: "spring", stiffness: 500, damping: 12, delay: index * 0.035 }}
                className="inline-block"
              >
                {char}
              </motion.span>
            ))}
          </span>

          <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 translate-y-1 scale-90 whitespace-nowrap rounded-md border border-border/60 bg-card px-2 py-1 text-[10px] font-medium text-foreground opacity-0 shadow-lg transition-all duration-200 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100">
            Thanks for using KEEN AI
            <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r border-border/60 bg-card" />
          </span>
        </motion.div>
      </motion.footer>
    </motion.div>
  );
}
