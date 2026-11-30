import type { SongDetail, SongSummary } from "./types";
import { SINGLE_PRICE_CENTS } from "./shop/prices";

/**
 * Six placeholder songs (PRD section 18) so the interface can be built before real files arrive.
 * Prices are samples; no stock photos.
 */
export const SAMPLE_SONGS: SongSummary[] = [
  ["Sample Song 1", "Reggae", 200, SINGLE_PRICE_CENTS],
  ["Sample Song 2", "Latin Pop", 245, SINGLE_PRICE_CENTS],
  ["Sample Song 3", "Disco", 192, SINGLE_PRICE_CENTS],
  ["Sample Song 4", "Tropical Pop", 228, SINGLE_PRICE_CENTS],
  ["Sample Song 5", "Reggae", 210, SINGLE_PRICE_CENTS],
  ["Sample Song 6", "Latin", 270, SINGLE_PRICE_CENTS],
].map(([title, style, lengthSeconds, priceCents], index) => ({
  id: `sample-${index + 1}`,
  slug: `sample-song-${index + 1}`,
  catalogueId: `DB-${String(index + 1).padStart(3, "0")}`,
  title: String(title),
  style: String(style),
  mood: "Sunny",
  language: "en",
  year: 2026,
  lengthSeconds: Number(lengthSeconds),
  coverKey: null,
  priceCents: Number(priceCents),
  formats: ["m4a", "mp3"],
  versionLabel: null,
  versionCount: 1,
  releaseAt: null,
  upcoming: false,
}));

/** Generates many sample songs for library and search tests (M4: 500 songs). */
export function generateSampleSongs(count: number, firstCatalogueNumber = 1): SongSummary[] {
  const styles = ["Reggae", "Latin", "Disco", "Tropical Pop", "Latin Pop"];
  const moods = ["Sunny", "Party", "Chill", "Romantic"];
  return Array.from({ length: count }, (_, index) => {
    const style = styles[index % styles.length] ?? "Reggae";
    const year = 2024 + (index % 3);
    return {
      id: `gen-${index + 1}`,
      slug: `generated-song-${index + 1}`,
      catalogueId: `DB-${String(firstCatalogueNumber + index).padStart(3, "0")}`,
      title: `Generated Song ${index + 1}`,
      style,
      mood: moods[index % moods.length] ?? null,
      language: index % 7 === 0 ? "de" : "en",
      year,
      lengthSeconds: 170 + ((index * 13) % 120),
      coverKey: null,
      priceCents: SINGLE_PRICE_CENTS,
      formats: ["m4a", "mp3"],
      versionLabel: null,
      versionCount: 1,
      releaseAt: new Date(Date.UTC(year, index % 12, 1 + (index % 28))).toISOString(),
      upcoming: false,
    };
  });
}

/** The six samples plus generated songs: 500 songs in total for library and search checks (M4). */
export function sampleCatalogue(total = 500): SongSummary[] {
  return [...SAMPLE_SONGS, ...generateSampleSongs(Math.max(0, total - SAMPLE_SONGS.length), SAMPLE_SONGS.length + 1)];
}

/**
 * One upcoming sample so the release date and notify-me state (FR-SONG-15) can be built and tested.
 * It is not part of the library catalogue.
 */
export const SAMPLE_UPCOMING: SongSummary = {
  id: "sample-9",
  slug: "coming-soon-sample",
  catalogueId: "DB-501",
  title: "Coming Soon Sample",
  style: "Tropical Pop",
  mood: "Sunny",
  language: "en",
  year: 2030,
  lengthSeconds: 215,
  coverKey: null,
  priceCents: SINGLE_PRICE_CENTS,
  formats: ["m4a", "mp3"],
  versionLabel: null,
  versionCount: 1,
  releaseAt: "2030-06-01T08:00:00.000Z",
  upcoming: true,
};

/** Sample code used by `/s/[code]` without a database: the catalogue id without its dash. */
export function sampleShortCode(catalogueId: string): string {
  return catalogueId.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

/**
 * Builds the full record for a sample song (PRD section 18, FR-SONG-16). Real text arrives
 * through admin; these words only exist so the page can be built before then.
 */
export function sampleSongDetail(summary: SongSummary): SongDetail {
  const hasText = summary.id.startsWith("sample-");
  return {
    ...summary,
    story: hasText
      ? "A placeholder story for this sample song. It tells where the idea came from and what the song is about, and it is replaced in admin with the real concept.\n\nA second paragraph shows how longer text wraps on a phone."
      : null,
    lyrics: summary.id === "sample-2" ? null : hasText
      ? "Verse one, a sunny line\nA second line that rhymes\n\nChorus, sing along\nThis is only a sample song"
      : null,
    productionType: "Music and production by Daddy Bailando, made with AI as a tool",
    isrc: null,
    rightsHolder: "Daddy Bailando",
    credits: [
      { role: "Music and production", name: "Daddy Bailando" },
      { role: "Lyrics", name: "Carl" },
    ],
    cdPriceCents: 1299,
    platformLinks: [],
    shortCode: sampleShortCode(summary.catalogueId),
    youtubeId: summary.id === "sample-1" ? "sample00001" : null,
    parentSongId: null,
    versions: [{ slug: summary.slug, versionLabel: summary.versionLabel }],
  };
}
