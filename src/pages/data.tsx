import { useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  StickyNote,
  Code2,
  FileText,
  Download,
  Trash2,
  Pencil,
  Search,
  Upload,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { apiGet, apiPost, apiPut, apiDelete, apiUpload } from "../lib/api";
import {
  downloadArtifact,
  artifactExtension,
  type Artifact,
  type ArtifactKind,
  type RagSource,
} from "../lib/artifacts";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Modal } from "../components/ui/modal";
import { Skeleton } from "../components/ui/skeleton";
import { cn } from "../lib/utils";
import { toast } from "sonner";

const kindMeta: Record<ArtifactKind, { label: string; icon: typeof StickyNote }> = {
  note: { label: "Note", icon: StickyNote },
  code: { label: "Code", icon: Code2 },
  pdf: { label: "PDF", icon: FileText },
};

const languages = [
  "typescript",
  "javascript",
  "python",
  "java",
  "c",
  "cpp",
  "csharp",
  "go",
  "rust",
  "html",
  "css",
  "json",
  "sql",
  "bash",
  "markdown",
  "text",
];

interface FormState {
  id?: number;
  kind: ArtifactKind;
  title: string;
  content: string;
  language: string;
}

const emptyForm = (kind: ArtifactKind): FormState => ({
  kind,
  title: "",
  content: "",
  language: kind === "code" ? "typescript" : "",
});

/** Monochrome indexing state shown as a dot plus a label. */
function indexingMeta(status: Artifact["embeddingStatus"]): {
  label: string;
  dot: string;
} {
  if (status === "ready") return { label: "Indexed", dot: "bg-foreground/70" };
  if (status === "failed") return { label: "Index failed", dot: "bg-foreground/25" };
  return { label: "Indexing…", dot: "bg-foreground/45 animate-pulse" };
}

export default function Data() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"all" | ArtifactKind>("all");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<FormState | null>(null);
  const [preview, setPreview] = useState<Artifact | null>(null);
  const [knowledgeQuery, setKnowledgeQuery] = useState("");
  const [knowledgeResults, setKnowledgeResults] = useState<RagSource[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: artifacts, isLoading } = useQuery({
    queryKey: ["artifacts"],
    queryFn: () => apiGet<Artifact[]>("/artifacts"),
  });

  const saveMutation = useMutation({
    mutationFn: (value: FormState) =>
      value.id
        ? apiPut<Artifact>(`/artifacts/${value.id}`, {
            title: value.title,
            content: value.content,
            language: value.language || null,
            kind: value.kind,
          })
        : apiPost<Artifact>("/artifacts", {
            kind: value.kind,
            title: value.title,
            content: value.content,
            language: value.language || null,
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["artifacts"] });
      toast.success("Saved to Data");
      setForm(null);
    },
    onError: () => toast.error("Could not save"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiDelete(`/artifacts/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["artifacts"] });
      toast.success("Deleted");
      setPreview(null);
    },
    onError: () => toast.error("Could not delete"),
  });

  const reindexMutation = useMutation({
    mutationFn: (id: number) =>
      apiPost<{ artifact: Artifact; indexed: number }>(`/artifacts/${id}/reindex`, {}),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["artifacts"] });
      setPreview((current) => (current?.id === data.artifact.id ? data.artifact : current));
      toast.success(
        `Reindexed ${data.indexed} chunk${data.indexed === 1 ? "" : "s"}`,
      );
    },
    onError: () => toast.error("Could not reindex"),
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      apiUpload<{ artifact: Artifact }>("/uploads", file),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["artifacts"] });
      toast.success(`Uploaded "${data.artifact.title}"`);
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Upload failed"),
  });

  const knowledgeSearch = useMutation({
    mutationFn: (query: string) =>
      apiPost<{ results: RagSource[] }>("/rag/search", { query, k: 6 }),
    onSuccess: (data) => setKnowledgeResults(data.results),
    onError: () => toast.error("Knowledge search failed"),
  });

  const counts = useMemo(() => {
    const list = artifacts ?? [];
    return {
      all: list.length,
      note: list.filter((a) => a.kind === "note").length,
      code: list.filter((a) => a.kind === "code").length,
      pdf: list.filter((a) => a.kind === "pdf").length,
    };
  }, [artifacts]);

  const filtered = useMemo(() => {
    const list = artifacts ?? [];
    const term = search.trim().toLowerCase();
    return list.filter((a) => {
      if (filter !== "all" && a.kind !== filter) return false;
      if (term && !`${a.title} ${a.content}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [artifacts, filter, search]);

  const handleDownload = async (artifact: Artifact) => {
    try {
      await downloadArtifact(artifact);
    } catch {
      toast.error("Download failed");
    }
  };

  const handleDownloadPdf = async (artifact: Artifact) => {
    try {
      await downloadArtifact(artifact, "pdf");
    } catch {
      toast.error("PDF export failed");
    }
  };

  const startEdit = (artifact: Artifact) => {
    setForm({
      id: artifact.id,
      kind: artifact.kind,
      title: artifact.title,
      content: artifact.content,
      language: artifact.language ?? "",
    });
    setPreview(null);
  };

  const editorTitle = form?.id
    ? "Edit"
    : form?.kind === "code"
      ? "New Code"
      : form?.kind === "pdf"
        ? "New PDF"
        : "New Note";

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Data</h1>
          <p className="mt-1 text-muted-foreground">
            Notes, code and PDFs — saved, searchable and downloadable.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) uploadMutation.mutate(file);
              event.target.value = "";
            }}
          />
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            loading={uploadMutation.isPending}
            title="Upload a PDF, DOCX, TXT or MD file"
          >
            <Upload className="h-4 w-4" /> Upload
          </Button>
          <Button variant="outline" onClick={() => setForm(emptyForm("note"))}>
            <StickyNote className="h-4 w-4" /> New Note
          </Button>
          <Button variant="outline" onClick={() => setForm(emptyForm("pdf"))}>
            <FileText className="h-4 w-4" /> New PDF
          </Button>
          <Button variant="glow" onClick={() => setForm(emptyForm("code"))}>
            <Code2 className="h-4 w-4" /> New Code
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search your data..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "note", "code", "pdf"] as const).map((key) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                filter === key
                  ? "border-foreground/50 bg-foreground/10 text-foreground"
                  : "border-border text-muted-foreground hover:bg-foreground/5",
              )}
            >
              {key === "all" ? "All" : kindMeta[key as ArtifactKind].label}
              <span className="ml-1 font-mono opacity-60">{counts[key]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-card/40 p-3 sm:p-4">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            const query = knowledgeQuery.trim();
            if (query) knowledgeSearch.mutate(query);
          }}
        >
          <div className="relative flex-1">
            <Sparkles className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={knowledgeQuery}
              onChange={(event) => setKnowledgeQuery(event.target.value)}
              placeholder="Ask your knowledge base (semantic search)..."
              className="pl-9"
            />
          </div>
          <Button
            type="submit"
            variant="outline"
            loading={knowledgeSearch.isPending}
            disabled={!knowledgeQuery.trim()}
          >
            <Search className="h-4 w-4" /> Search
          </Button>
        </form>

        {knowledgeResults && (
          <div className="mt-3 border-t border-border/40 pt-3">
            {knowledgeResults.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No indexed matches yet. Create or upload data, then try a different question.
              </p>
            ) : (
              <ul className="space-y-2">
                {knowledgeResults.map((result) => (
                  <li key={`${result.type}-${result.id}-${result.ref}`} className="text-sm">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-mono text-foreground/70">[{result.ref}]</span>
                      <span className="font-medium text-foreground">{result.title}</span>
                      <span className="capitalize">{result.type}</span>
                      <span className="ml-auto font-mono">
                        {(result.score * 100).toFixed(0)}% match
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-muted-foreground">{result.snippet}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/70 py-16 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-foreground/5">
            <FileText className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="font-medium">Nothing here yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a note or code file, or save a chat message with the bookmark icon.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((artifact) => {
            const Meta = kindMeta[artifact.kind];
            const Icon = Meta.icon;
            return (
              <Card
                key={artifact.id}
                className="group flex cursor-pointer flex-col"
                onClick={() => setPreview(artifact)}
              >
                <CardContent className="flex flex-1 flex-col p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      <Icon className="h-3.5 w-3.5" />
                      {Meta.label}
                      {artifact.language ? ` · ${artifact.language}` : ""}
                    </span>
                    <span className="flex items-center gap-2 shrink-0 text-[10px] text-muted-foreground">
                      {(() => {
                        const indexing = indexingMeta(artifact.embeddingStatus);
                        return (
                          <span className="flex items-center gap-1" title={`${indexing.label} for search`}>
                            <span className={cn("h-1.5 w-1.5 rounded-full", indexing.dot)} />
                            <span className="hidden sm:inline">{indexing.label}</span>
                          </span>
                        );
                      })()}
                      {new Date(artifact.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="truncate font-semibold">{artifact.title}</h3>
                  <p className="mt-1 line-clamp-3 flex-1 text-sm text-muted-foreground">
                    {artifact.content || "Empty"}
                  </p>
                  <div
                    className="mt-4 flex items-center gap-1 opacity-60 transition-opacity md:opacity-0 md:group-hover:opacity-100"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDownload(artifact)}
                      title="Download"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => startEdit(artifact)}
                      title="Edit"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm(`Delete "${artifact.title}"?`)) {
                          deleteMutation.mutate(artifact.id);
                        }
                      }}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                      .{artifactExtension(artifact)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={editorTitle}>
        {form && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              saveMutation.mutate(form);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="artifact-title">Title</Label>
              <Input
                id="artifact-title"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="Untitled"
              />
            </div>

            {form.kind === "code" && (
              <div className="space-y-2">
                <Label htmlFor="artifact-language">Language</Label>
                <select
                  id="artifact-language"
                  value={form.language}
                  onChange={(event) => setForm({ ...form, language: event.target.value })}
                  className="flex h-10 w-full rounded-lg border border-input bg-background/60 px-3 text-sm transition-colors hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {languages.map((language) => (
                    <option key={language} value={language}>
                      {language}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="artifact-content">Content</Label>
              <textarea
                id="artifact-content"
                value={form.content}
                onChange={(event) => setForm({ ...form, content: event.target.value })}
                rows={14}
                placeholder={
                  form.kind === "code"
                    ? "// your code"
                    : form.kind === "pdf"
                      ? "Write the document content..."
                      : "Write your note..."
                }
                className={cn(
                  "w-full rounded-lg border border-input bg-background/60 p-3 text-sm transition-colors hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  form.kind === "code" && "font-mono",
                )}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setForm(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="glow" loading={saveMutation.isPending}>
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview?.title || "Preview"}
        className="max-w-3xl"
      >
        {preview && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded border border-border px-1.5 py-0.5 uppercase tracking-[0.15em]">
                {kindMeta[preview.kind].label}
              </span>
              {preview.language && <span className="font-mono">{preview.language}</span>}
              <span>·</span>
              <span>{new Date(preview.updatedAt).toLocaleString()}</span>
              <span>·</span>
              {(() => {
                const indexing = indexingMeta(preview.embeddingStatus);
                return (
                  <span className="flex items-center gap-1" title={`${indexing.label} for search`}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", indexing.dot)} />
                    {indexing.label}
                  </span>
                );
              })()}
            </div>

            <pre
              className={cn(
                "max-h-[50vh] overflow-auto whitespace-pre-wrap rounded-lg border border-border/60 bg-background/40 p-4 text-sm",
                preview.kind === "code" && "font-mono",
              )}
            >
              {preview.content || "Empty"}
            </pre>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  if (window.confirm(`Delete "${preview.title}"?`)) {
                    deleteMutation.mutate(preview.id);
                  }
                }}
              >
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
              <Button variant="outline" onClick={() => startEdit(preview)}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
              <Button
                variant="outline"
                onClick={() => reindexMutation.mutate(preview.id)}
                loading={reindexMutation.isPending}
                title="Re-chunk and re-embed this artifact"
              >
                <RefreshCw className="h-4 w-4" /> Reindex
              </Button>
              {preview.kind !== "pdf" && (
                <Button variant="outline" onClick={() => handleDownloadPdf(preview)}>
                  <FileText className="h-4 w-4" /> PDF
                </Button>
              )}
              <Button variant="glow" onClick={() => handleDownload(preview)}>
                <Download className="h-4 w-4" /> Download .{artifactExtension(preview)}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </motion.div>
  );
}
