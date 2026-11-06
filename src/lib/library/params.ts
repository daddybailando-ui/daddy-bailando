/**
 * Library state lives in the address (FR-LIB-08): search, filters and sort, so a view can be shared.
 * Everything from the browser is treated as untrusted and clamped here.
 */
export const SORTS = ["relevance", "newest", "oldest", "title", "popular"] as const;
export type LibrarySort = (typeof SORTS)[number];

export const AVAILABLE = ["stream", "download", "cd"] as const;
export type Available = (typeof AVAILABLE)[number];

export type LibraryQuery = {
  q: string;
  style: string[];
  year: number[];
  language: string[];
  mood: string[];
  available: Available[];
  collection: string | null;
  /** Show every version of a song instead of one entry per song (FR-SONG-17). */
  allVersions: boolean;
  sort: LibrarySort;
};

export const PAGE_SIZE = 24;
const MAX_VALUES = 12;
const MAX_TEXT = 80;

type RawInput = URLSearchParams | Record<string, string | string[] | undefined>;

function readAll(input: RawInput, key: string): string[] {
  if (input instanceof URLSearchParams) return input.getAll(key);
  const value = input[key];
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function readList(input: RawInput, key: string): string[] {
  const values = readAll(input, key)
    .flatMap((value) => value.split(","))
    .map((value) => value.trim().slice(0, MAX_TEXT))
    .filter(Boolean);
  return [...new Set(values)].slice(0, MAX_VALUES);
}

export function defaultSort(q: string): LibrarySort {
  return q ? "relevance" : "newest";
}

export function parseLibraryQuery(input: RawInput): LibraryQuery {
  const q = (readAll(input, "q")[0] ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  const sortValue = readAll(input, "sort")[0];
  let sort: LibrarySort = (SORTS as readonly string[]).includes(sortValue ?? "")
    ? (sortValue as LibrarySort)
    : defaultSort(q);
  // Best match only makes sense with a search word.
  if (sort === "relevance" && !q) sort = "newest";

  const year = readList(input, "year")
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value >= 1900 && value <= 2200);

  return {
    q,
    style: readList(input, "style"),
    year,
    language: readList(input, "language").map((value) => value.toLowerCase()),
    mood: readList(input, "mood"),
    available: readList(input, "available").filter((value): value is Available =>
      (AVAILABLE as readonly string[]).includes(value),
    ),
    collection: readList(input, "collection")[0] ?? null,
    allVersions: readAll(input, "versions")[0] === "all",
    sort,
  };
}

/** Builds the address query, leaving out every default so shared links stay short. */
export function toSearchParams(query: LibraryQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  for (const style of query.style) params.append("style", style);
  for (const year of query.year) params.append("year", String(year));
  for (const language of query.language) params.append("language", language);
  for (const mood of query.mood) params.append("mood", mood);
  for (const available of query.available) params.append("available", available);
  if (query.collection) params.set("collection", query.collection);
  if (query.allVersions) params.set("versions", "all");
  if (query.sort !== defaultSort(query.q)) params.set("sort", query.sort);
  return params;
}

export function toQueryString(query: LibraryQuery): string {
  return toSearchParams(query).toString();
}

export const EMPTY_QUERY: LibraryQuery = {
  q: "",
  style: [],
  year: [],
  language: [],
  mood: [],
  available: [],
  collection: null,
  allVersions: false,
  sort: "newest",
};

/** Number of chosen filters, not counting the search word or the sort. */
export function activeFilterCount(query: LibraryQuery): number {
  return (
    query.style.length +
    query.year.length +
    query.language.length +
    query.mood.length +
    query.available.length +
    (query.collection ? 1 : 0) +
    (query.allVersions ? 1 : 0)
  );
}

export type LibraryFacets = {
  /** Count of published songs, one per song (FR-LIB-01). */
  total: number;
  styles: string[];
  years: number[];
  languages: string[];
  moods: string[];
  collections: Array<{ slug: string; title: string }>;
};

export type LibraryPage = {
  songs: import("@/lib/types").SongSummary[];
  total: number;
  nextCursor: number | null;
};
