import { describe, expect, it } from "vitest";
import { importCsvFromTags, tagsFromAudioBytes } from "./audio-file-tags";

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function synchsafe(value: number): number[] {
  return [(value >>> 21) & 0x7f, (value >>> 14) & 0x7f, (value >>> 7) & 0x7f, value & 0x7f];
}

function id3v23(frames: Array<{ id: string; text: string }>): Uint8Array {
  const body: number[] = [];
  for (const frame of frames) {
    const text = [3, ...new TextEncoder().encode(frame.text)];
    body.push(...frame.id.split("").map((char) => char.charCodeAt(0)), ...u32(text.length), 0, 0, ...text);
  }
  return Uint8Array.from([
    ..."ID3".split("").map((char) => char.charCodeAt(0)),
    3,
    0,
    0,
    ...synchsafe(body.length),
    ...body,
  ]);
}

function mp4Data(type: string, text: string): number[] {
  const encoded = [...new TextEncoder().encode(text)];
  const data = [...u32(16 + encoded.length), ..."data".split("").map((char) => char.charCodeAt(0)), 1, 0, 0, 0, 0, 0, 0, 0, ...encoded];
  return [...u32(8 + data.length), type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3), ...data];
}

describe("audio file tags", () => {
  it("reads an ID3 title and genre, dropping only a trailing comma", () => {
    const bytes = id3v23([
      { id: "TIT2", text: "Hulu Pulu" },
      { id: "TCON", text: "Reggae, Pop," },
    ]);
    expect(tagsFromAudioBytes("01. ignored.mp3", bytes)).toEqual({ title: "Hulu Pulu", style: "Reggae, Pop" });
  });

  it("reads MP4 title and genre atoms", () => {
    const nam = mp4Data("\u00a9nam", "Calypso Lady");
    const gen = mp4Data("\u00a9gen", "Feel-Good Music");
    const ilst = Uint8Array.from([...u32(8 + nam.length + gen.length), 0x69, 0x6c, 0x73, 0x74, ...nam, ...gen]);
    expect(tagsFromAudioBytes("track.m4a", ilst)).toEqual({ title: "Calypso Lady", style: "Feel-Good Music" });
  });

  it("uses the file name when the file has no tags", () => {
    expect(tagsFromAudioBytes("18. Ding ding dong.m4a", new Uint8Array())).toEqual({
      title: "Ding ding dong",
      style: null,
    });
  });

  it("builds a CSV the importer already accepts", () => {
    const csv = importCsvFromTags([
      { fileName: "hulu.mp3", title: "Hulu, Pulu", style: "Reggae" },
      { fileName: "plain.mp3", title: "Plain", style: null },
    ]);
    expect(csv).toBe('file_name,title,style\nhulu.mp3,"Hulu, Pulu",Reggae\nplain.mp3,Plain,');
  });
});
