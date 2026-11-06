import Script from "next/script";

/**
 * Plausible analytics (PRD section 15): no cookies, so it needs no consent. It loads only when the
 * site's domain is configured, so development and test runs send nothing.
 */
export function PlausibleScript() {
  const domain = process.env.PLAUSIBLE_DOMAIN;
  if (!domain) return null;
  return <Script defer data-domain={domain} src="https://plausible.io/js/script.js" strategy="afterInteractive" />;
}
