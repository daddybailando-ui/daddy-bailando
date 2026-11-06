export type NavKey = "songs" | "subscribe" | "forSingersAndRadio" | "about" | "contact";

export const NAV_LINKS: ReadonlyArray<{ key: NavKey; href: string }> = [
  { key: "songs", href: "/songs" },
  { key: "subscribe", href: "/subscribe" },
  { key: "forSingersAndRadio", href: "/for-singers-and-radio" },
  { key: "about", href: "/about" },
  { key: "contact", href: "/contact" },
];

/** FR-NAV-05: Subscribe is the solid button on desktop, not a link in the row. */
export const DESKTOP_NAV_LINKS = NAV_LINKS.filter((link) => link.key !== "subscribe");

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
