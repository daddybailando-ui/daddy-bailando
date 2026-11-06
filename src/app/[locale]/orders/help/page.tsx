import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/Button";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "order" });
  return { title: t("helpTitle"), robots: { index: false, follow: false } };
}

/**
 * Where a download link that cannot be matched to an order ends up (FR-SHOP-10). The way forward is
 * the order page from the receipt email, or a message to Carl.
 */
export default async function OrderHelpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("order");
  return (
    <div className="container-page section flex max-w-3xl flex-col gap-6">
      <h1 className="type-h1">{t("helpTitle")}</h1>
      <p className="measure text-soft">{t("helpText")}</p>
      <div className="flex flex-wrap gap-3">
        <Button href="/contact?topic=download" size="lg">
          {t("needHelp")}
        </Button>
        <Button href="/songs" variant="secondary" size="lg">
          {t("browseSongs")}
        </Button>
      </div>
    </div>
  );
}
