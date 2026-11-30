import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { MessageSquare, Plus, Trash2, Send, User, Bot, Menu, X, BookmarkPlus } from "lucide-react";
import { apiGet, apiPost, apiDelete, apiUrl, getAuthHeaders } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { cn } from "../lib/utils";
import { toast } from "sonner";

interface Conversation {
  id: number;
  title: string;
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

export default function Chat() {
  const [activeId, setActiveId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [streamingContent, setStreamingContent] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      if (activeId) queryClient.invalidateQueries({ queryKey: ["conversation", activeId] });
      setActiveId(null);
    },
  });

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
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConv?.messages, streamingContent]);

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
    <div className="flex h-[calc(100vh-7rem)] gap-4">
      <div
        className={cn(
          "flex w-72 shrink-0 flex-col overflow-hidden rounded-xl border border-border/60 bg-card/40 backdrop-blur-sm transition-all",
          sidebarOpen ? "block" : "hidden md:hidden",
        )}
      >
        <div className="border-b border-border/50 p-3">
          <Button
            onClick={() => createConv.mutate()}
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
              onClick={() => setActiveId(conv.id)}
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
      </div>

      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="fixed bottom-4 left-4 z-10 rounded-full bg-primary p-3 text-primary-foreground shadow-lg cursor-pointer md:hidden"
      >
        {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-border/60 bg-card/40 backdrop-blur-sm">
        {!activeId ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="space-y-4 text-center">
              <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-border/60 bg-foreground/5">
                <div className="animate-spin-slow absolute inset-0 rounded-2xl border border-dashed border-foreground/20" />
                <Bot className="h-8 w-8 text-foreground" />
              </div>
              <h2 className="text-xl font-semibold">KEEN AI Terminal</h2>
              <p className="mx-auto max-w-sm text-sm text-muted-foreground">
                Select a conversation or start a new one
              </p>
              <Button onClick={() => createConv.mutate()} variant="glow" loading={createConv.isPending}>
                <Plus className="h-4 w-4" /> Start New Conversation
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-border/50 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-foreground animate-pulse" />
                <span className="truncate text-sm font-medium">
                  {activeConv?.title || "Conversation"}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                {conversationTokens > 0 && (
                  <span className="font-mono" title="Total tokens used in this conversation">
                    {formatTokens(conversationTokens)} tokens
                  </span>
                )}
                <span>NVIDIA NIM</span>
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
                        "max-w-[75%] whitespace-pre-wrap rounded-xl px-4 py-2.5 text-sm",
                        msg.role === "user"
                          ? "bubble-user bg-primary text-primary-foreground"
                          : "border border-border/60 bg-muted/60",
                      )}
                    >
                      {msg.content}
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
                    <div className="max-w-[75%] whitespace-pre-wrap rounded-xl border border-border/60 bg-muted/60 px-4 py-2.5 text-sm">
                      {streamingContent}
                      <span className="animate-blink ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 bg-foreground/70" />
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
