import type { OgTokens } from "@/lib/og-tokens";

export type EmailDetail = { label: string; value: string };

export type EmailContent = {
  lang: string;
  preheader?: string;
  heading: string;
  paragraphs: ReadonlyArray<string>;
  /** One solid orange button, as on the site. */
  button?: { label: string; url: string };
  /** Extra links under the button (for example one per song). */
  links?: ReadonlyArray<{ label: string; url: string }>;
  /** A titled block of label and value rows, such as the receipt. */
  table?: { title: string; rows: ReadonlyArray<EmailDetail>; strongLastRow?: boolean };
  /** Cover images for the songs on the receipt. Only absolute https addresses are accepted. */
  images?: ReadonlyArray<{ src: string; alt: string }>;
  /** Small print lines, such as the seller details and why this email was sent. */
  footer: ReadonlyArray<string>;
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Only web addresses become links; anything else is dropped so a bad value cannot become a script link. */
function safeUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? escapeHtml(url) : "#";
}

/**
 * HTML and plain-text versions of one email. Mail programs ignore CSS variables, so the colours
 * come from the design tokens read out of `globals.css` (PRD section 4.2).
 */
export function renderEmail(content: EmailContent, tokens: OgTokens): { html: string; text: string } {
  const { bg, surface, text: ink, soft, accent } = tokens;
  const font = "'DM Sans', Arial, Helvetica, sans-serif";

  const paragraphs = content.paragraphs
    .map((line) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${ink};">${escapeHtml(line)}</p>`)
    .join("");

  const button = content.button
    ? `<p style="margin:8px 0 24px;"><a href="${safeUrl(content.button.url)}" style="display:inline-block;background:${accent};color:${bg};font-weight:600;font-size:16px;text-decoration:none;padding:14px 28px;border-radius:999px;">${escapeHtml(content.button.label)}</a></p>`
    : "";

  const links = content.links?.length
    ? `<ul style="margin:0 0 24px;padding:0;list-style:none;">${content.links
        .map(
          (link) =>
            `<li style="margin:0 0 8px;"><a href="${safeUrl(link.url)}" style="color:${accent};font-size:16px;">${escapeHtml(link.label)}</a></li>`,
        )
        .join("")}</ul>`
    : "";

  const images = content.images?.length
    ? content.images
        .map((image) => {
          const src = safeUrl(image.src);
          if (!src.startsWith("https://")) return "";
          return `<img src="${src}" alt="${escapeHtml(image.alt)}" width="160" height="160" style="display:block;width:160px;height:160px;margin:0 0 16px;border-radius:12px;border:0;">`;
        })
        .join("")
    : "";

  const table = content.table
    ? `<h2 style="margin:24px 0 8px;font-size:18px;color:${ink};">${escapeHtml(content.table.title)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 24px;">${content.table.rows
        .map((row, index, all) => {
          const strong = content.table?.strongLastRow && index === all.length - 1;
          const weight = strong ? "font-weight:600;" : "";
          return `<tr><td style="padding:8px 0;border-bottom:1px solid ${soft};font-size:15px;color:${strong ? ink : soft};${weight}">${escapeHtml(row.label)}</td><td align="right" style="padding:8px 0;border-bottom:1px solid ${soft};font-size:15px;color:${ink};${weight}">${escapeHtml(row.value)}</td></tr>`;
        })
        .join("")}</table>`
    : "";

  const footer = content.footer
    .map((line) => `<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:${soft};">${escapeHtml(line)}</p>`)
    .join("");

  const html = `<!doctype html>
<html lang="${escapeHtml(content.lang)}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark"><title>${escapeHtml(content.heading)}</title></head>
<body style="margin:0;padding:0;background:${bg};font-family:${font};">
${content.preheader ? `<div style="display:none;max-height:0;overflow:hidden;color:${bg};">${escapeHtml(content.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${surface};border-radius:20px;"><tr><td style="padding:32px 28px;">
<p style="margin:0 0 20px;font-size:14px;letter-spacing:0.04em;color:${accent};font-weight:600;">DADDY BAILANDO</p>
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;color:${ink};">${escapeHtml(content.heading)}</h1>
${paragraphs}${images}${button}${links}${table}${footer}
</td></tr></table>
</td></tr></table>
</body></html>`;

  const lines: string[] = [content.heading, "", ...content.paragraphs.flatMap((line) => [line, ""])];
  if (content.button) lines.push(`${content.button.label}: ${content.button.url}`, "");
  for (const link of content.links ?? []) lines.push(`${link.label}: ${link.url}`);
  if (content.links?.length) lines.push("");
  if (content.table) {
    lines.push(content.table.title);
    for (const row of content.table.rows) lines.push(`${row.label}: ${row.value}`);
    lines.push("");
  }
  lines.push(...content.footer);

  return { html, text: lines.join("\n") };
}
