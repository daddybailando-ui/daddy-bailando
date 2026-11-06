import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlanSwitcher } from "@/components/subscribe/PlanSwitcher";
import { isLocale } from "@/i18n/routing";
import { listPlans } from "@/lib/data/plans";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "subscribe" });
  return pageMetadata({ locale, path: "/subscribe", title: t("metaTitle"), description: t("metaDescription") });
}

/** Subscribe plans preview (FR-SUB-01 to 09). Phase 1 uses notify-me instead of billing. */
export default async function SubscribePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [t, plans] = await Promise.all([getTranslations("subscribe"), listPlans()]);

  return (
    <div className="container-page section flex flex-col gap-10">
      <header className="flex max-w-3xl flex-col gap-4">
        <h1 className="type-display">{t("title")}</h1>
        <p className="text-lg text-soft">{t("intro")}</p>
      </header>
      <PlanSwitcher plans={plans} />
    </div>
  );
}
