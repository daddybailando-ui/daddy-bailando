const SONG_DESTRUCTIVE_ADMINS = new Set(["music@daddybailando.de", "mkl@etik.com"]);

export function canDeleteOrArchiveSongs(email: string): boolean {
  return SONG_DESTRUCTIVE_ADMINS.has(email.trim().toLowerCase());
}
