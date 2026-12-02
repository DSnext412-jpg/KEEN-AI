import path from "node:path";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

/** Max upload size. Kept small enough for the Render free tier. */
export const MAX_UPLOAD_BYTES = Number(process.env.UPLOAD_MAX_BYTES || 10 * 1024 * 1024);

export const ALLOWED_UPLOAD_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"] as const;

export type UploadKind = "pdf" | "docx" | "text";

export interface ExtractedDocument {
  kind: UploadKind;
  title: string;
  text: string;
  /** Artifact kind used by the library UI. */
  artifactKind: "pdf" | "note";
}

/** Removes pdf-parse's `-- N of M --` page separators and normalizes spaces. */
function cleanPdfText(text: string): string {
  return text
    .replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gm, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

export function uploadKindFromFilename(filename: string): UploadKind | null {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".pdf") return "pdf";
  if (ext === ".docx") return "docx";
  if (ext === ".txt" || ext === ".md") return "text";
  return null;
}

export function isAllowedUpload(filename: string): boolean {
  return uploadKindFromFilename(filename) !== null;
}

/** Extracts plain text from a PDF, DOCX, TXT or Markdown file. */
export async function extractDocument(
  filename: string,
  buffer: Buffer,
): Promise<ExtractedDocument> {
  const kind = uploadKindFromFilename(filename);
  if (!kind) {
    throw new Error("Unsupported file type. Upload a PDF, DOCX, TXT or MD file.");
  }

  const baseTitle = path.basename(filename, path.extname(filename)).trim() || "Untitled";
  const title = baseTitle.slice(0, 200);

  if (kind === "pdf") {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      const text = cleanPdfText(result.text ?? "");
      if (!text) throw new Error("No extractable text found. The PDF may be scanned images.");
      return { kind, title, text, artifactKind: "pdf" };
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }

  if (kind === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value ?? "").replace(/\r\n/g, "\n").trim();
    if (!text) throw new Error("No extractable text found in the DOCX file.");
    return { kind, title, text, artifactKind: "note" };
  }

  const text = buffer.toString("utf8").replace(/\r\n/g, "\n").trim();
  if (!text) throw new Error("The file is empty.");
  return { kind, title, text, artifactKind: "note" };
}
