import { PassThrough, Readable } from "node:stream";
import { getTranslations } from "next-intl/server";
import { getPageText } from "@/lib/data/pages";
import { getSiteSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * archiver 8 is ESM with named classes; the installed `@types/archiver` still describes version 7,
 * so only the few members used here are typed.
 */
type ZipWriter = {
  on(event: "error", listener: (error: Error) => void): unknown;
  pipe(destination: PassThrough): unknown;
  append(content: string, options: { name: string }): unknown;
  finalize(): Promise<void>;
};
type ArchiverModule = { ZipArchive: new (options: { zlib: { level: number } }) => ZipWriter };

/**
 * Builds a press kit ZIP on the fly from admin page texts (FR-ABOUT-05). When Carl later adds
 * portraits and logos in admin, they are appended here; until then the ZIP still carries a dated
 * biography and song list note so journalists have something to open.
 */
export async function GET() {
  try {
    return await buildKit();
  } catch (error) {
    console.error("[press-kit] could not build the ZIP", error);
    const detail = process.env.NODE_ENV === "production" ? "" : ` (${error instanceof Error ? error.message : String(error)})`;
    return new Response(`The press kit is not available right now.${detail}`, { status: 500 });
  }
}

async function buildKit(): Promise<Response> {
  const [settings, t, bio, archiver] = await Promise.all([
    getSiteSettings(),
    getTranslations({ locale: "en", namespace: "about" }),
    getPageText("about.story", "en"),
    import("archiver") as unknown as Promise<ArchiverModule>,
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  const readme = [
    `Daddy Bailando press kit`,
    `Version date: ${stamp}`,
    ``,
    bio ?? t("storyDefault"),
    ``,
    `Contact: ${settings.contactEmail ?? "see the Contact page"}`,
    `Site: ${settings.siteUrl}`,
  ].join("\n");

  const pass = new PassThrough();
  const archive = new archiver.ZipArchive({ zlib: { level: 9 } });
  archive.on("error", (error: Error) => pass.destroy(error));
  archive.pipe(pass);
  archive.append(readme, { name: "README.txt" });
  archive.append(`${t("pressSongListNote")}\n`, { name: "song-list.txt" });
  void archive.finalize();

  return new Response(Readable.toWeb(pass) as ReadableStream, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="daddy-bailando-press-kit-${stamp}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
