import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import Script from "next/script";
import { preconnect } from "react-dom";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { PendingActionRunner } from "@/components/auth/PendingActionRunner";
import { CheckoutProvider } from "@/components/checkout/CheckoutProvider";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { supabaseConfigured } from "@/lib/supabase/server";
import { PlaylistProvider } from "@/components/playlist/PlaylistProvider";
import { configuredProviders } from "@/lib/payments";
import { ConsentBanner } from "@/components/consent/ConsentBanner";
import { PlausibleScript } from "@/components/consent/PlausibleScript";
import { PlayerRoot } from "@/components/player/PlayerRoot";
import { BackToTop } from "@/components/shell/BackToTop";
import { MobileScrollReset } from "@/components/shell/MobileScrollReset";
import { MOBILE_REFRESH_TOP_SCRIPT } from "@/lib/mobile-refresh-top";
import { Footer } from "@/components/shell/Footer";
import { Header } from "@/components/shell/Header";
import { LatestSongStrip } from "@/components/shell/LatestSongStrip";
import { SearchOverlay } from "@/components/shell/SearchOverlay";
import { ShellProvider } from "@/components/shell/ShellContext";
import { ToastProvider } from "@/components/ui/Toast";
import { routing } from "@/i18n/routing";
import { dmSans, outfit } from "@/lib/fonts";
import { mediaBaseOrigin } from "@/lib/media";
import { getSiteSettings } from "@/lib/settings";
import "../globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0E0E12",
  colorScheme: "dark",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  const settings = await getSiteSettings();
  return {
    metadataBase: new URL(settings.siteUrl),
    title: { default: t("defaultTitle"), template: `%s | ${t("siteName")}` },
    description: t("defaultDescription"),
    applicationName: t("siteName"),
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const [settings, t] = await Promise.all([getSiteSettings(), getTranslations()]);
  // Covers come from another address (the media bucket); opening that connection early shortens the first image (NFR-03).
  const mediaOrigin = mediaBaseOrigin();
  if (mediaOrigin) preconnect(mediaOrigin);
  // Sign-in is on when Supabase is set up; AUTH_GATE_FORCE lets the tests exercise the dialog without it.
  const authEnabled =
    supabaseConfigured() || (process.env.NODE_ENV !== "production" && process.env.AUTH_GATE_FORCE === "1");

  return (
    <html lang={locale} className={`${outfit.variable} ${dmSans.variable}`}>
      <body>
        <Script id="mobile-refresh-top" strategy="beforeInteractive">
          {MOBILE_REFRESH_TOP_SCRIPT}
        </Script>
        <NextIntlClientProvider>
          <MotionProvider>
          <AuthProvider
            authEnabled={authEnabled}
            requireSignInToBuy={settings.requireSignInToBuy}
            memberFullPlay={settings.memberFullPlay}
          >
          <ToastProvider>
            <ShellProvider>
              <CheckoutProvider
                providers={configuredProviders()}
                vat={{ includesVat: true, ratePercent: settings.vatRatePercent }}
              >
              <PlaylistProvider>
              <a
                href="#main"
                className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-pill bg-accent px-5 py-3 font-heading font-medium text-on-accent focus:translate-y-0"
              >
                {t("common.skipToContent")}
              </a>
              <Header social={settings.social} contactEmail={settings.contactEmail} />
              <div style={{ paddingBottom: "var(--player-space)" }}>
                <main
                  id="main"
                  tabIndex={-1}
                  className="outline-none"
                  style={{
                    paddingTop: "calc(var(--header-h) + var(--safe-top))",
                    minHeight: "100dvh",
                  }}
                >
                  {children}
                </main>
                <LatestSongStrip />
                <Footer settings={settings} />
              </div>
              <SearchOverlay />
              <MobileScrollReset />
              <BackToTop />
              <PlayerRoot />
              <ConsentBanner optionalServices={settings.adsEnabled} />
              <PlausibleScript />
              <PendingActionRunner />
              </PlaylistProvider>
              </CheckoutProvider>
            </ShellProvider>
          </ToastProvider>
          </AuthProvider>
          </MotionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
