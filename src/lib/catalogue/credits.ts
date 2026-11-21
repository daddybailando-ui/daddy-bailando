/**
 * Production credits for catalogue songs (FR-SONG-09).
 * Carl Bausch is the only producer. Carl Bausch Music is music and production.
 * A composer tag is not copied into those roles. Karl-Heinz Mohr is left out
 * unless a later confirmed composer credit is supplied for that one release.
 */
const MOHR = /karl[-\s]?heinz\s+mohr/i;

export function isKarlHeinzMohr(name: string): boolean {
  return MOHR.test(name);
}

export type CatalogueCredit = { role: string; name: string };

export function catalogueCredits(tags?: { lyric?: string | null }): CatalogueCredit[] {
  const credits: CatalogueCredit[] = [
    { role: "Artist", name: "Daddy Bailando" },
    { role: "Music and Production", name: "Carl Bausch Music" },
    { role: "Producer", name: "Carl Bausch" },
  ];
  const lyric = tags?.lyric?.replace(/\u0000/g, "").replace(/\s+/g, " ").trim() ?? "";
  if (lyric && !isKarlHeinzMohr(lyric)) credits.push({ role: "Lyrics", name: lyric });
  return credits;
}
