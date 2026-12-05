import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { originOf, securityHeaders } from "./src/lib/security/headers";
import { LEGACY_REDIRECTS } from "./src/lib/redirects";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: false,
  // The database can take a while to answer the first query from Vercel's build region.
  staticPageGenerationTimeout: 180,
  async headers() {
    const headers = securityHeaders({
      isDev: process.env.NODE_ENV !== "production",
      mediaOrigin: originOf(process.env.NEXT_PUBLIC_MEDIA_BASE_URL),
      supabaseOrigin: originOf(process.env.NEXT_PUBLIC_SUPABASE_URL),
      r2Origin: originOf(
        process.env.R2_ACCOUNT_ID && process.env.R2_BUCKET_PRIVATE
          ? `https://${process.env.R2_BUCKET_PRIVATE}.${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
          : undefined,
      ),
      plausibleHost: process.env.PLAUSIBLE_DOMAIN ? "https://plausible.io" : undefined,
      noindex: process.env.NOINDEX === "true",
    });
    return [{ source: "/:path*", headers }];
  },
  // Old addresses on the current daddybailando.com keep working (PRD section 15).
  async redirects() {
    return LEGACY_REDIRECTS.map((entry) => ({ source: entry.from, destination: entry.to, permanent: true }));
  },
};

export default withNextIntl(nextConfig);
