import { getAuthHeaders, apiUrl } from "./api";

export type ArtifactKind = "note" | "code" | "pdf";

export interface Artifact {
  id: number;
  userId: string;
  kind: ArtifactKind;
  title: string;
  content: string;
  language: string | null;
  embeddingStatus: "pending" | "ready" | "failed" | string;
  contentHash?: string | null;
  sourceFilePath?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UploadRecord {
  id: number;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: "pending" | "processing" | "ready" | "failed";
  error?: string | null;
  artifactId: number | null;
  createdAt: string;
}

export interface RagSource {
  ref: number;
  type: "artifact" | "message" | "conversation" | "upload";
  id: number;
  title: string;
  snippet: string;
  score: number;
}

const CODE_EXTENSIONS: Record<string, string> = {
  typescript: "ts",
  javascript: "js",
  python: "py",
  java: "java",
  c: "c",
  cpp: "cpp",
  csharp: "cs",
  go: "go",
  rust: "rs",
  html: "html",
  css: "css",
  json: "json",
  sql: "sql",
  bash: "sh",
  shell: "sh",
  markdown: "md",
  text: "txt",
};

export function codeExtension(language?: string | null): string {
  if (!language) return "txt";
  return CODE_EXTENSIONS[language.toLowerCase()] ?? "txt";
}

export function artifactExtension(artifact: Artifact): string {
  if (artifact.kind === "pdf") return "pdf";
  if (artifact.kind === "code") return codeExtension(artifact.language);
  return "md";
}

function safeFilename(title: string, ext: string): string {
  const base =
    title
      .replace(/[^a-zA-Z0-9-_ ]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 80) || "artifact";
  return `${base}.${ext}`;
}

/**
 * Fetches the artifact with the auth header and triggers a browser download.
 * `format: "pdf"` exports a note or code snippet as a PDF on the fly.
 */
export async function downloadArtifact(
  artifact: Artifact,
  format: "native" | "pdf" = "native",
): Promise<void> {
  const query = format === "pdf" && artifact.kind !== "pdf" ? "?format=pdf" : "";
  const res = await fetch(apiUrl(`/artifacts/${artifact.id}/download${query}`), {
    headers: { ...(await getAuthHeaders()) },
  });
  if (!res.ok) throw new Error("Download failed");

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const ext = format === "pdf" ? "pdf" : artifactExtension(artifact);
  link.download = safeFilename(artifact.title, ext);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
