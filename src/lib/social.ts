export type SocialKey =
  | "spotify"
  | "appleMusic"
  | "youtube"
  | "instagram"
  | "soundcloud"
  | "audiomack"
  | "hearthis"
  | "amazonMusic"
  | "deezer";

/** Order in which platform links are shown. Client-safe (no server imports). */
export const SOCIAL_ORDER: SocialKey[] = [
  "spotify",
  "appleMusic",
  "youtube",
  "instagram",
  "soundcloud",
  "audiomack",
  "hearthis",
  "amazonMusic",
  "deezer",
];
