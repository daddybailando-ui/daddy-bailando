import { genreFromAudioTag, titleFromAudioFileName } from "@/lib/catalogue/audio-genre";

export type AudioFileTags = {
  title: string;
  style: string | null;
};

/** Title and style for one import row. Style is the genre tag, unchanged except a trailing comma. */
export function tagsFromAudioBytes(fileName: string, bytes: Uint8Array): AudioFileTags {
  const embedded = readId3(bytes) ?? readMp4(bytes);
  const title = embedded?.title?.trim() || titleFromAudioFileName(fileName);
  return { title, style: genreFromAudioTag(embedded?.genre) };
}

export function importCsvFromTags(rows: Array<{ fileName: string } & AudioFileTags>): string {
  const header = "file_name,title,style";
  const body = rows.map((row) => [csvCell(row.fileName), csvCell(row.title), csvCell(row.style ?? "")].join(","));
  return [header, ...body].join("\n");
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

type Embedded = { title: string | null; genre: string | null };

function readId3(bytes: Uint8Array): Embedded | null {
  if (bytes.length < 10 || ascii(bytes, 0, 3) !== "ID3") return null;
  const version = bytes[3] ?? 0;
  if (version !== 3 && version !== 4) return null;
  const tagSize = synchsafe(bytes[6] ?? 0, bytes[7] ?? 0, bytes[8] ?? 0, bytes[9] ?? 0);
  const end = Math.min(bytes.length, 10 + tagSize);
  let offset = 10;
  if ((bytes[5] ?? 0) & 0x40) {
    if (offset + 4 > end) return null;
    const ext = version === 4 ? synchsafe(bytes[offset] ?? 0, bytes[offset + 1] ?? 0, bytes[offset + 2] ?? 0, bytes[offset + 3] ?? 0) : u32(bytes, offset);
    offset += ext;
  }
  let title: string | null = null;
  let genre: string | null = null;
  while (offset + 10 <= end) {
    const id = ascii(bytes, offset, 4);
    if (id === "\0\0\0\0" || id.trim() === "") break;
    const size = version === 4 ? synchsafe(bytes[offset + 4] ?? 0, bytes[offset + 5] ?? 0, bytes[offset + 6] ?? 0, bytes[offset + 7] ?? 0) : u32(bytes, offset + 4);
    const frameStart = offset + 10;
    const frameEnd = Math.min(end, frameStart + size);
    if (size <= 0 || frameEnd < frameStart) break;
    if ((id === "TIT2" || id === "TCON") && frameEnd > frameStart) {
      const text = decodeId3Text(bytes.subarray(frameStart, frameEnd));
      if (id === "TIT2") title = text;
      if (id === "TCON" && text) genre = text.replace(/^\(\d+\)\s*/, "");
    }
    offset = frameEnd;
  }
  if (!title && !genre) return null;
  return { title, genre };
}

function readMp4(bytes: Uint8Array): Embedded | null {
  const ilst = findAtom(bytes, "ilst");
  if (!ilst) return null;
  let title: string | null = null;
  let genre: string | null = null;
  let offset = 0;
  while (offset + 8 <= ilst.length) {
    const size = u32(ilst, offset);
    if (size < 8 || offset + size > ilst.length) break;
    const type = ascii(ilst, offset + 4, 4);
    const body = ilst.subarray(offset + 8, offset + size);
    const text = mp4DataText(body);
    if (type === "\u00a9nam") title = text;
    if (type === "\u00a9gen") genre = text;
    offset += size;
  }
  if (!title && !genre) return null;
  return { title, genre };
}

function mp4DataText(atomBody: Uint8Array): string | null {
  if (atomBody.length < 16 || ascii(atomBody, 4, 4) !== "data") return null;
  const dataSize = u32(atomBody, 0);
  const type = atomBody[8] ?? 0;
  if (type !== 1) return null;
  const start = 16;
  const end = Math.min(atomBody.length, dataSize);
  if (end <= start) return null;
  return utf8(atomBody.subarray(start, end)).replace(/\0/g, "").trim() || null;
}

/** Find a child atom even when this slice starts in the middle of the file. */
function findAtom(bytes: Uint8Array, type: string): Uint8Array | null {
  const needle = new TextEncoder().encode(type);
  for (let i = 0; i + 8 + needle.length <= bytes.length; i += 1) {
    let match = true;
    for (let n = 0; n < needle.length; n += 1) {
      if (bytes[i + 4 + n] !== needle[n]) {
        match = false;
        break;
      }
    }
    if (!match) continue;
    const size = u32(bytes, i);
    if (size >= 8 && i + size <= bytes.length) return bytes.subarray(i + 8, i + size);
  }
  return null;
}

function decodeId3Text(frame: Uint8Array): string | null {
  if (frame.length < 2) return null;
  const encoding = frame[0] ?? 0;
  const data = frame.subarray(1);
  let text = "";
  if (encoding === 0) text = latin1(data);
  else if (encoding === 3) text = utf8(data);
  else if (encoding === 1 || encoding === 2) text = utf16(data, encoding === 2);
  else return null;
  const cleaned = text.replace(/\0/g, "").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function synchsafe(b0: number, b1: number, b2: number, b3: number): number {
  return ((b0 & 0x7f) << 21) | ((b1 & 0x7f) << 14) | ((b2 & 0x7f) << 7) | (b3 & 0x7f);
}

function u32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 24) | ((bytes[offset + 1] ?? 0) << 16) | ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += String.fromCharCode(bytes[offset + i] ?? 0);
  return out;
}

function latin1(bytes: Uint8Array): string {
  return ascii(bytes, 0, bytes.length);
}

function utf8(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function utf16(bytes: Uint8Array, bigEndian: boolean): string {
  let offset = 0;
  let le = !bigEndian;
  if (!bigEndian && bytes.length >= 2) {
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      le = false;
      offset = 2;
    } else if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      le = true;
      offset = 2;
    }
  }
  const codes: number[] = [];
  for (let i = offset; i + 1 < bytes.length; i += 2) {
    const code = le ? (bytes[i] ?? 0) | ((bytes[i + 1] ?? 0) << 8) : ((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0);
    if (code === 0) break;
    codes.push(code);
  }
  return String.fromCharCode(...codes);
}

const TAG_HEAD = 512 * 1024;
const TAG_TAIL = 2 * 1024 * 1024;

/** Read only the start and, for MP4, the end of a file. Genre and title sit in those regions. */
export async function tagsFromAudioFile(file: File): Promise<AudioFileTags> {
  const head = new Uint8Array(await file.slice(0, Math.min(file.size, TAG_HEAD)).arrayBuffer());
  let tags = tagsFromAudioBytes(file.name, head);
  const needsTail = !tags.style && file.size > head.length && /\.(m4a|mp4|aac)$/i.test(file.name);
  if (needsTail) {
    const tail = new Uint8Array(await file.slice(Math.max(0, file.size - TAG_TAIL)).arrayBuffer());
    const fromTail = tagsFromAudioBytes(file.name, tail);
    tags = { title: fromTail.title !== titleFromAudioFileName(file.name) ? fromTail.title : tags.title, style: fromTail.style ?? tags.style };
  }
  return tags;
}
