import { revalidatePath } from "next/cache";

/** Collection pages list songs, so they are rebuilt on the next visit after any change (decision 53). */
export function revalidateCollectionPages(): void {
  revalidatePath("/[locale]/collections/[slug]", "page");
  revalidatePath("/sitemap.xml");
}

/** Song pages are cached and rebuilt on publish (PRD section 6). Call after any song change. */
export function revalidateSongPages(slug?: string): void {
  for (const prefix of ["", "/de", "/es", "/fr"]) {
    if (slug) revalidatePath(`${prefix}/songs/${slug}`);
    revalidatePath(`${prefix}/songs`);
    revalidatePath(prefix || "/");
  }
  // Every page shows the newest song above the footer, so every page is rebuilt on its next visit.
  revalidatePath("/[locale]", "layout");
  revalidateCollectionPages();
}
