import { PDFDocument, StandardFonts } from "pdf-lib";

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 56;
const BODY_SIZE = 11;
const BODY_LEADING = 16;
const TITLE_SIZE = 18;
const TITLE_LEADING = 24;

// Standard PDF fonts only encode WinAnsi, so strip anything that would make
// pdf-lib throw (emoji, CJK, etc.).
function sanitize(text: string): string {
  return text.replace(/[^\n\t\x20-\xFF]/g, "?");
}

function wrapLine(
  line: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  size: number,
  maxWidth: number,
): string[] {
  if (line === "") return [""];

  const out: string[] = [];
  let current = "";

  for (const word of line.split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) out.push(current);

    // Break words that are wider than a full line.
    if (font.widthOfTextAtSize(word, size) > maxWidth) {
      let chunk = "";
      for (const char of word) {
        if (font.widthOfTextAtSize(chunk + char, size) > maxWidth) {
          out.push(chunk);
          chunk = char;
        } else {
          chunk += char;
        }
      }
      current = chunk;
    } else {
      current = word;
    }
  }

  if (current) out.push(current);
  return out;
}

/** Renders a title + plain-text body into a downloadable PDF. */
export async function renderTextPdf(title: string, content: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const heading = await doc.embedFont(StandardFonts.HelveticaBold);

  const maxWidth = PAGE_WIDTH - MARGIN * 2;
  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const newPage = () => {
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  };

  const titleLines = wrapLine(sanitize(title || "Untitled"), heading, TITLE_SIZE, maxWidth);
  for (const line of titleLines) {
    if (y < MARGIN + TITLE_LEADING) newPage();
    page.drawText(line, { x: MARGIN, y, font: heading, size: TITLE_SIZE });
    y -= TITLE_LEADING;
  }
  y -= 10;

  const bodyLines = sanitize(content)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .flatMap((line) => wrapLine(line, body, BODY_SIZE, maxWidth));

  for (const line of bodyLines) {
    if (y < MARGIN) newPage();
    page.drawText(line, { x: MARGIN, y, font: body, size: BODY_SIZE });
    y -= BODY_LEADING;
  }

  return doc.save();
}
