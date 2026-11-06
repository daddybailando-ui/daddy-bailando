import { ImageResponse } from "next/og";
import { getSongPage } from "@/lib/data/song-page";
import { loadOgLogo, loadOgTokens } from "@/lib/og-tokens";
import { ARTIST_NAME } from "@/lib/seo";

export const dynamic = "force-dynamic";

const SIZE = { width: 1200, height: 630 };

/**
 * Share image for a page or a song with no cover yet (FR-SONG-12, FR-ABOUT-08): the title on the
 * page background with a short orange line, a soft orange glow and the round logo. Songs with a
 * cover use the card the audio worker makes from it.
 */
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const [lookup, tokens, logo] = await Promise.all([getSongPage(slug), loadOgTokens(), loadOgLogo()]);
  const title = lookup.kind === "found" ? lookup.song.title : ARTIST_NAME;
  const meta = lookup.kind === "found" ? `${ARTIST_NAME} · ${lookup.song.style}` : "";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: 80,
          background: `radial-gradient(60% 90% at 100% 0%, ${tokens.accent}40, ${tokens.bg} 70%)`,
          backgroundColor: tokens.bg,
          color: tokens.text,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", flex: 1, paddingRight: 40 }}>
          <div style={{ width: 120, height: 8, borderRadius: 4, background: tokens.accent, marginBottom: 32 }} />
          <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.05, maxHeight: 280, overflow: "hidden" }}>
            {title}
          </div>
          {meta ? <div style={{ fontSize: 36, marginTop: 24, color: tokens.soft }}>{meta}</div> : null}
        </div>
        {logo ? (
          // A generated image cannot use next/image; this is plain markup for the image renderer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            width={300}
            height={300}
            style={{ width: 300, height: 300, borderRadius: 150, border: `2px solid ${tokens.accent}80` }}
          />
        ) : null}
      </div>
    ),
    { ...SIZE, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
