import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { MessageSquare, Plus, Trash2, Send, User, Bot, Menu, X, BookmarkPlus, Database } from "lucide-react";
import { apiGet, apiPost, apiPut, apiDelete, getAuthHeaders, apiUrl } from "../lib/api";
import type { RagSource } from "../lib/artifacts";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Markdown } from "../components/markdown";
import { cn } from "../lib/utils";
import { toast } from "sonner";

interface Conversation {
  id: number;
  title: string;
  useRag?: boolean;
  createdAt: string;
}

interface Message {
  id: number;
  conversationId: number;
  role: "user" | "assistant";
  content: string;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  sources?: RagSource[] | null;
  createdAt: string;
}

/** Compact token counts: 892 → "892", 1234 → "1.2k". */
function formatTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return value.toLocaleString();
}

function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-start gap-3"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-foreground/5 text-foreground">
        <Bot className="h-4 w-4" />
      </div>
      <div className="flex items-center gap-1.5 rounded-xl border border-border/60 bg-muted/60 px-4 py-3">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-foreground/70"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </motion.div>
  );
}

/** Collapsible citations attached to an assistant answer. */
function Sources({ sources }: { sources: RagSource[] }) {
  if (sources.length === 0) return null;
  return (
    <details className="mt-2 border-t border-border/40 pt-2 text-xs text-muted-foreground">
      <summary className="cursor-pointer select-none font-medium text-foreground/80">
        {sources.length} source{sources.length === 1 ? "" : "s"}
      </summary>
      <ul className="mt-2 space-y-2">
        {sources.map((source) => (
          <li key={`${source.type}-${source.id}-${source.ref}`} className="leading-snug">
            <span className="font-mono text-foreground/70">[{source.ref}]</span>{" "}
            <span className="font-medium text-foreground/90">{source.title}</span>
            <span className="mx-1 opacity-50">·</span>
            <span className="capitalize">{source.type}</span>
            <p className="mt-0.5 line-clamp-2 opacity-80">{source.snippet}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Reads `?conversation=<id>` so a refresh keeps the selected conversation. */
function readConversationId(): number | null {
  const raw = new URLSearchParams(window.location.search).get("conversation");
  if (!raw) return null;
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export default function Chat() {
  const [activeId, setActiveId] = useState<number | null>(() => readConversationId());
  const [input, setInput] = useState("");
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingSources, setStreamingSources] = useState<RagSource[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Keep the selected conversation in the URL without adding history entries,
  // so refresh and deep links restore it.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (activeId === null) params.delete("conversation");
    else params.set("conversation", String(activeId));
    const query = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}`,
    );
  }, [activeId]);

  // Browser back/forward can restore a different ?conversation value.
  useEffect(() => {
    const onPopState = () => setActiveId(readConversationId());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // On small screens the conversation list is an off-canvas drawer: lock the
  // page behind it and close it with Escape.
  useEffect(() => {
    if (!sidebarOpen) return;
    if (window.matchMedia("(min-width: 768px)").matches) return;

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [sidebarOpen]);

  const { data: conversations } = useQuery({
    queryKey: ["conversations"],
    queryFn: () => apiGet<Conversation[]>("/ai/conversations"),
  });

  const { data: activeConv, refetch: refetchConv } = useQuery({
    queryKey: ["conversation", activeId],
    queryFn: () => apiGet<Conversation & { messages: Message[] }>(`/ai/conversations/${activeId}`),
    enabled: activeId !== null,
  });

  const createConv = useMutation({
    mutationFn: () => apiPost<Conversation>("/ai/conversations", { title: "New Conversation" }),
    onSuccess: (conv) => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      setActiveId(conv.id);
    },
  });

  const deleteConv = useMutation({
    mutationFn: (id: number) => apiDelete(`/ai/conversations/${id}`),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      // Only close the open conversation if it was the one deleted.
      if (activeId === id) setActiveId(null);
      else if (activeId) queryClient.invalidateQueries({ queryKey: ["conversation", activeId] });
    },
  });

  const toggleRag = useMutation({
    mutationFn: (useRag: boolean) =>
      apiPut<Conversation>(`/ai/conversations/${activeId}`, { useRag }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversation", activeId] });
    },
    onError: () => toast.error("Could not update the data setting"),
  });

  // Forget in-flight citations when switching conversations.
  useEffect(() => {
    setStreamingSources([]);
  }, [activeId]);

  const saveToData = useCallback(async (content: string) => {
    const firstLine = content.split("\n").find((line) => line.trim()) ?? "Chat message";
    const title = firstLine.trim().slice(0, 60) || "Chat message";
    try {
      await apiPost("/artifacts", { kind: "note", title, content });
      toast.success("Saved to Data");
    } catch {
      toast.error("Could not save to Data");
    }
  }, []);

  useEffect(() => {
    // Smooth scrolling per token queues animations; jump while streaming and
    // smooth-scroll once the final message lands.
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? "auto" : "smooth" });
  }, [activeConv?.messages, streamingContent, isStreaming]);

  const conversationTokens = useMemo(
    () => (activeConv?.messages ?? []).reduce((sum, msg) => sum + (msg.totalTokens ?? 0), 0),
    [activeConv?.messages],
  );

  const sendMessage = useCallback(async () => {
    if (!input.trim() || !activeId || isStreaming) return;
    const msgContent = input.trim();
    setInput("");
    setIsStreaming(true);
    setStreamingContent("");
    setStreamingSources([]);

    const prevData = queryClient.getQueryData<Conversation & { messages: Message[] }>(["conversation", activeId]);
    if (prevData) {
      queryClient.setQueryData(["conversation", activeId], {
        ...prevData,
        messages: [
          ...prevData.messages,
          {
            id: -Date.now(),
            conversationId: activeId,
            role: "user" as const,
            content: msgContent,
            createdAt: new Date().toISOString(),
          },
        ],
      });
    }

    try {
      const res = await fetch(apiUrl(`/ai/conversations/${activeId}/messages`), {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
        body: JSON.stringify({ content: msgContent }),
      });
      if (!res.ok) throw new Error("Failed to send message");
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No reader available");
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.done) {
                setIsStreaming(false);
                refetchConv();
              } else if (data.content) {
                setStreamingContent((prev) => prev + data.content);
              } else if (Array.isArray(data.sources)) {
                setStreamingSources(data.sources as RagSource[]);
              } else if (data.error) {
                console.error(data.error);
                setIsStreaming(false);
              }
            } catch {
              // Ignore malformed SSE lines.
            }
          }
        }
      }
    } catch (err) {
      console.error(err);
      setIsStreaming(false);
    }
  }, [input, activeId, isStreaming, queryClient, refetchConv]);

  return (
    <div className="relative flex h-[calc(100dvh-7rem)] gap-0 md:gap-4">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "w-72 shrink-0 flex-col overflow-hidden border-border/60 bg-card/40 backdrop-blur-sm",
          "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:h-full max-md:rounded-r-xl max-md:border-r max-md:bg-card",
          "md:flex md:rounded-xl md:border",
          sidebarOpen ? "flex" : "hidden md:flex",
        )}
        aria-label="Conversations"
      >
        <div className="flex h-12 items-center justify-between border-b border-border/50 px-3 md:hidden">
          <span className="text-sm font-semibold">Conversations</span>
          <button
            onClick={() => setSidebarOpen(false)}
            className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Close conversations"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="border-b border-border/50 p-3">
          <Button
            onClick={() => {
              createConv.mutate();
              setSidebarOpen(false);
            }}
            className="w-full"
            variant="glow"
            size="sm"
            loading={createConv.isPending}
          >
            <Plus className="h-4 w-4" /> New Chat
          </Button>
        </div>

        <div className="flex items-center justify-between border-b border-border/50 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <span>Conversations</span>
          <span className="font-mono">{conversations?.length ?? 0}</span>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {conversations?.map((conv) => (
            <div
              key={conv.id}
              className={cn(
                "group flex items-center gap-2 rounded-lg px-3 py-2 text-sm cursor-pointer transition-all duration-200",
                activeId === conv.id
                  ? "bg-foreground/10 text-foreground"
                  : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
              )}
              onClick={() => {
                setActiveId(conv.id);
                setSidebarOpen(false);
              }}
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate">{conv.title}</span>
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  deleteConv.mutate(conv.id);
                }}
                className="text-muted-foreground opacity-0 transition-all hover:text-foreground group-hover:opacity-100 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}

          {conversations?.length === 0 && (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              No conversations yet.
            </p>
          )}
        </div>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-border/60 bg-card/40 backdrop-blur-sm">
        {!activeId ? (
          <>
            <div className="flex h-12 items-center border-b border-border/50 px-3 md:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
                aria-label="Open conversations"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="ml-2 text-sm font-medium">Chat</span>
            </div>
            <div className="flex flex-1 items-center justify-center p-4">
              <div className="space-y-4 text-center">
              <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-border/60 bg-foreground/5">
                <div className="animate-spin-slow absolute inset-0 rounded-2xl border border-dashed border-foreground/20" />
                <Bot className="h-8 w-8 text-foreground" />
              </div>
              <h2 className="text-xl font-semibold">KEEN AI Terminal</h2>
              <p className="mx-auto max-w-sm text-sm text-muted-foreground">
                Select a conversation or start a new one
              </p>
              <Button
                onClick={() => {
                  createConv.mutate();
                  setSidebarOpen(false);
                }}
                variant="glow"
                loading={createConv.isPending}
              >
                <Plus className="h-4 w-4" /> Start New Conversation
              </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-border/50 px-3 py-3 sm:px-4">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground md:hidden"
                  aria-label="Open conversations"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-foreground animate-pulse" />
                <span className="truncate text-sm font-medium">
                  {activeConv?.title || "Conversation"}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground sm:gap-3">
                {conversationTokens > 0 && (
                  <span className="hidden font-mono sm:inline" title="Total tokens used in this conversation">
                    {formatTokens(conversationTokens)} tokens
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => activeConv && toggleRag.mutate(!activeConv.useRag)}
                  disabled={toggleRag.isPending || !activeConv}
                  title={
                    activeConv?.useRag
                      ? "Answers use your saved data (click to turn off)"
                      : "Answers use general knowledge only (click to use your data)"
                  }
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
                    activeConv?.useRag
                      ? "border-foreground/40 bg-foreground/10 text-foreground"
                      : "border-border text-muted-foreground hover:bg-foreground/5",
                  )}
                >
                  <Database className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Use my data</span>
                  <span className="font-mono opacity-70">{activeConv?.useRag ? "on" : "off"}</span>
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <AnimatePresence>
                {activeConv?.messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn("group flex gap-3", msg.role === "user" ? "justify-end" : "justify-start")}
                  >
                    {msg.role === "assistant" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-foreground/5 text-foreground">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}
                    <div
                      className={cn(
                        "max-w-[85%] rounded-xl px-4 py-2.5 text-sm sm:max-w-[75%]",
                        msg.role === "user"
                          ? "bubble-user whitespace-pre-wrap bg-primary text-primary-foreground"
                          : "border border-border/60 bg-muted/60",
                      )}
                    >
                      {msg.role === "assistant" ? <Markdown content={msg.content} /> : msg.content}
                      {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                        <Sources sources={msg.sources} />
                      )}
                      {msg.role === "assistant" && msg.totalTokens != null && (
                        <div className="mt-2 flex items-center gap-2 border-t border-border/40 pt-1.5 font-mono text-[10px] text-muted-foreground">
                          <span title="Prompt tokens">↑ {formatTokens(msg.promptTokens ?? 0)}</span>
                          <span title="Completion tokens">↓ {formatTokens(msg.completionTokens ?? 0)}</span>
                          <span className="ml-auto" title="Total tokens">
                            {formatTokens(msg.totalTokens)} total
                          </span>
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => saveToData(msg.content)}
                      className="self-center text-muted-foreground opacity-60 transition-opacity hover:text-foreground focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
                      title="Save to Data"
                      aria-label="Save to Data"
                    >
                      <BookmarkPlus className="h-4 w-4" />
                    </button>
                    {msg.role === "user" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-secondary">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </motion.div>
                ))}

                {isStreaming && !streamingContent && <TypingIndicator key="typing" />}

                {isStreaming && streamingContent && (
                  <motion.div
                    key="streaming"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex justify-start gap-3"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-foreground/5 text-foreground">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-xl border border-border/60 bg-muted/60 px-4 py-2.5 text-sm sm:max-w-[75%]">
                      {streamingContent}
                      <span className="animate-blink ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 bg-foreground/70" />
                      <Sources sources={streamingSources} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div ref={messagesEndRef} />
            </div>

            <div className="border-t border-border/50 p-4">
              <div className="flex gap-2">
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Type your message..."
                  disabled={isStreaming}
                  className="flex-1"
                />
                <Button onClick={sendMessage} disabled={!input.trim() || isStreaming} loading={isStreaming} size="icon">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
