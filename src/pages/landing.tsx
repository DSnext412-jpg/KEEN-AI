import { Link } from "wouter";
import { ArrowRight, Bot, Zap, Lock, MessageSquare, Sparkles } from "lucide-react";
import { Button } from "../components/ui/button";
import { Logo } from "../components/logo";
import { motion } from "framer-motion";

const features = [
  { icon: Bot, title: "AI-Powered Chat", description: "Real-time streaming conversations with NVIDIA NIM." },
  { icon: Zap, title: "Lightning Fast", description: "SSE streaming for zero-latency responses." },
  { icon: Lock, title: "Secure Auth", description: "Supabase authentication with email/password." },
  { icon: MessageSquare, title: "Conversation History", description: "All your chats saved and organized." },
];

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.1 } },
};

const item = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" as const } },
};

export default function Landing() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <nav className="relative z-20 mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2">
          <Logo className="logo-glow h-8 w-8" />
          <span className="text-lg font-semibold tracking-tight">KEEN AI</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/login" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
            Sign In
          </Link>
          <Link href="/login">
            <Button size="sm" variant="glow">Get Started</Button>
          </Link>
        </div>
      </nav>

      <section className="relative flex flex-col items-center justify-center px-6 pb-16 pt-20 text-center md:pt-24">
        <div className="pointer-events-none absolute left-1/2 top-4 h-[34rem] w-[34rem] -translate-x-1/2">
          <div className="absolute inset-0 rounded-full bg-foreground/10 blur-[110px]" />
          <div className="hero-orb animate-spin-slow h-full w-full rounded-full opacity-70" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="relative z-10"
        >
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-foreground/5 px-4 py-1.5 text-sm text-foreground/80 backdrop-blur-sm">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-foreground/60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-foreground" />
            </span>
            Powered by NVIDIA NIM
          </div>

          <h1 className="max-w-3xl text-5xl font-extrabold leading-tight tracking-tight md:text-7xl">
            Think alongside <span className="text-shimmer">AI</span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
            A monochrome command center for builders and creators. Real-time AI conversations, organized thoughts, and intelligent assistance.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link href="/login">
              <Button size="lg" variant="glow">
                Start Thinking <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline">Learn More</Button>
            </Link>
          </div>
        </motion.div>
      </section>

      <section className="relative z-10 mx-auto max-w-5xl px-6 pb-16">
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4"
        >
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <motion.div
                key={feature.title}
                variants={item}
                whileHover={{ y: -6 }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                className="group relative overflow-hidden rounded-xl border border-border/60 bg-card/40 p-6 backdrop-blur-sm transition-colors duration-300 hover:border-foreground/25 hover:bg-card/70"
              >
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-foreground/50 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-foreground/5 text-foreground transition-all duration-300 group-hover:scale-110 group-hover:rotate-3 group-hover:bg-foreground/10">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mb-1 font-semibold">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </motion.div>
            );
          })}
        </motion.div>
      </section>

      {/* Created by dipak footer - same as dashboard */}
      <footer className="mb-8 text-center">
        <motion.footer
          variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 }, hover: { scale: 1.05 } }}
          initial="hidden"
          animate="show"
          whileHover="hover"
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
        </motion.footer>
      </footer>

      <section className="relative z-10 mx-auto max-w-5xl px-6 pb-24">
        <div className="card-glow flex flex-col items-center justify-between gap-6 rounded-2xl border border-border/60 bg-card/40 p-8 text-center backdrop-blur-sm md:flex-row md:text-left">
          <div>
            <div className="mb-2 flex items-center justify-center gap-2 md:justify-start">
              <Sparkles className="h-4 w-4" />
              <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Zero noise</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Ready to think bigger?</h2>
            <p className="mt-1 text-sm text-muted-foreground">One workspace. One AI. A sharper way to work.</p>
          </div>
          <Link href="/login">
            <Button size="lg" variant="glow">
              Enter Workspace <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
