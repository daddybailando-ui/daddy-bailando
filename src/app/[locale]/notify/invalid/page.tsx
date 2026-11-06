import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/Button";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "notify" });
  return { title: t("invalidTitle"), robots: { index: false, follow: false } };
}

export default async function NotifyInvalidPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("notify");
  return (
    <div className="container-page section flex max-w-xl flex-col gap-6">
      <h1 className="type-h1">{t("invalidTitle")}</h1>
      <p className="text-soft">{t("invalidText")}</p>
      <Button href="/subscribe" className="self-start">
        {t("tryAgain")}
      </Button>
    </div>
  );
}
