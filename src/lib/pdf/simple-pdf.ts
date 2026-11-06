/**
 * A very small PDF writer for plain text documents (the station licence, FR-IND-11). Text only, A4,
 * built-in Helvetica fonts, Latin characters. No third-party code and nothing is fetched.
 */

export type PdfBlock = { text: string; style?: "title" | "heading" | "body" | "small"; space?: number };

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 56;
const STYLES = {
  title: { font: "F2", size: 20, lead: 28 },
  heading: { font: "F2", size: 13, lead: 20 },
  body: { font: "F1", size: 10.5, lead: 15 },
  small: { font: "F1", size: 9, lead: 13 },
} as const;

/** Average Helvetica character width is about half the font size; slightly wider is safe. */
function wrap(text: string, size: number): string[] {
  const maxChars = Math.floor((PAGE_WIDTH - 2 * MARGIN) / (size * 0.52));
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > maxChars && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Latin-1 text for a PDF string: unknown characters become "?" and the PDF specials are escaped. */
function pdfString(text: string): string {
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0) ?? 63;
    if (char === "\\" || char === "(" || char === ")") out += `\\${char}`;
    else if (code < 32) out += " ";
    else if (code <= 255) out += char;
    else out += "?";
  }
  return out;
}

export function buildPdf(blocks: ReadonlyArray<PdfBlock>, info: { title: string }): Buffer {
  const pages: string[][] = [[]];
  let y = PAGE_HEIGHT - MARGIN;

  for (const block of blocks) {
    const style = STYLES[block.style ?? "body"];
    y -= block.space ?? 0;
    for (const line of wrap(block.text, style.size)) {
      if (y - style.lead < MARGIN) {
        pages.push([]);
        y = PAGE_HEIGHT - MARGIN;
      }
      y -= style.lead;
      const page = pages[pages.length - 1];
      if (line && page) page.push(`BT /${style.font} ${style.size} Tf ${MARGIN} ${y.toFixed(1)} Td (${pdfString(line)}) Tj ET`);
    }
  }

  // Objects: 1 catalog, 2 pages, 3 font regular, 4 font bold, 5 info, then a page and content per page.
  const objects: string[] = [];
  const pageIds = pages.map((_, index) => 6 + index * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  objects[5] = `<< /Title (${pdfString(info.title)}) /Producer (Daddy Bailando portal) >>`;
  pages.forEach((lines, index) => {
    const pageId = 6 + index * 2;
    const stream = lines.join("\n");
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[pageId + 1] = `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`;
  });

  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = Buffer.byteLength(body, "latin1");
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefAt = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) body += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}
