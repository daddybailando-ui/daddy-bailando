export type SongFormat = "m4a" | "mp3" | "wav";

export type SongStatus = "draft" | "scheduled" | "published";

/** Fields needed to show a song on a card or row (FR-LIB-06). */
export type SongSummary = {
  id: string;
  slug: string;
  catalogueId: string;
  title: string;
  style: string;
  mood: string | null;
  language: string;
  year: number;
  lengthSeconds: number;
  coverKey: string | null;
  priceCents: number;
  formats: SongFormat[];
  versionLabel: string | null;
  versionCount: number;
  releaseAt: string | null;
  upcoming: boolean;
};

/** A queued song. `albumTitle` is set only when playback started from that album, so the cover and the name match. */
export type QueuedSong = SongSummary & { albumTitle?: string | null };

export type SongCredit = { role: string; name: string };

export type PlatformLink = { platform: string; url: string };

export type SongDetail = SongSummary & {
  story: string | null;
  lyrics: string | null;
  productionType: string | null;
  isrc: string | null;
  rightsHolder: string;
  credits: SongCredit[];
  cdPriceCents: number | null;
  platformLinks: PlatformLink[];
  shortCode: string | null;
  youtubeId: string | null;
  parentSongId: string | null;
  versions: Array<{ slug: string; versionLabel: string | null }>;
};

export type Plan = {
  key: string;
  name: string;
  priceMonthCents: number;
  priceYearCents: number;
  playlistLimit: number | null;
  playlistSongLimit: number | null;
  fullPlay: boolean;
  adFree: boolean;
  downloadDiscountPercent: number;
  features: string[];
};

export type Partner = {
  id: string;
  name: string;
  type: string;
  description: string;
  url: string;
  logoKey: string | null;
};
