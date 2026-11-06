import type { SongSummary } from "@/lib/types";
import { bestWordScore, fold, tokenize } from "./match";
import type { LibraryFacets, LibraryPage, LibraryQuery } from "./params";

/** Deterministic stand-in for "plays in the last 30 days" when there is no database. */
export function samplePlays(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 5000;
}

function releaseTime(song: SongSummary): number {
  return song.releaseAt ? Date.parse(song.releaseAt) : Date.UTC(song.year, 0, 1);
}

/** Score of a song for the typed words; 0 when any word does not match (all words are required). */
export function relevance(song: SongSummary, tokens: ReadonlyArray<string>): number {
  if (tokens.length === 0) return 1;
  const titleWords = tokenize(song.title);
  const styleWords = [...tokenize(song.style), ...tokenize(song.mood ?? "")];
  let total = 0;
  for (const token of tokens) {
    const inTitle = bestWordScore(token, titleWords);
    const inStyle = bestWordScore(token, styleWords);
    const best = Math.max(inTitle * 3, inStyle * 2);
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

/** Filters and sorts a catalogue held in memory. Same rules as the database search. */
export function searchMemory(
  catalogue: ReadonlyArray<SongSummary>,
  query: LibraryQuery,
  page: { limit: number; offset: number },
): LibraryPage {
  const tokens = tokenize(query.q);
  const styles = new Set(query.style.map(fold));
  const moods = new Set(query.mood.map(fold));
  const years = new Set(query.year);
  const languages = new Set(query.language);

  const scored: Array<{ song: SongSummary; score: number }> = [];
  for (const song of catalogue) {
    if (styles.size > 0 && !styles.has(fold(song.style))) continue;
    if (moods.size > 0 && !moods.has(fold(song.mood ?? ""))) continue;
    if (years.size > 0 && !years.has(song.year)) continue;
    if (languages.size > 0 && !languages.has(song.language)) continue;
    if (query.collection) continue; // the sample catalogue has no collections
    if (query.available.length > 0) {
      const ok = query.available.some((kind) => {
        if (kind === "stream") return true;
        if (kind === "download") return song.formats.length > 0;
        return false; // no CD in the sample catalogue
      });
      if (!ok) continue;
    }
    const score = relevance(song, tokens);
    if (score === 0) continue;
    scored.push({ song, score });
  }

  scored.sort((a, b) => {
    const byTitle = a.song.title.localeCompare(b.song.title, "en", { numeric: true, sensitivity: "base" });
    const newest = releaseTime(b.song) - releaseTime(a.song);
    switch (query.sort) {
      case "relevance":
        return b.score - a.score || newest || byTitle;
      case "oldest":
        return -newest || byTitle;
      case "title":
        return byTitle;
      case "popular":
        return samplePlays(b.song.id) - samplePlays(a.song.id) || newest || byTitle;
      default:
        return newest || byTitle;
    }
  });

  const slice = scored.slice(page.offset, page.offset + page.limit).map((entry) => entry.song);
  const next = page.offset + slice.length;
  return { songs: slice, total: scored.length, nextCursor: next < scored.length ? next : null };
}

export function facetsFromMemory(catalogue: ReadonlyArray<SongSummary>): LibraryFacets {
  const unique = <T,>(values: T[]): T[] => [...new Set(values)];
  return {
    total: catalogue.length,
    styles: unique(catalogue.map((song) => song.style)).sort((a, b) => a.localeCompare(b)),
    years: unique(catalogue.map((song) => song.year)).sort((a, b) => b - a),
    languages: unique(catalogue.map((song) => song.language)).sort(),
    moods: unique(catalogue.flatMap((song) => (song.mood ? [song.mood] : []))).sort((a, b) =>
      a.localeCompare(b),
    ),
    collections: [],
  };
}
