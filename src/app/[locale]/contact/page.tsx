import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ContactForm } from "@/components/forms/ContactForm";
import { Accordion } from "@/components/ui/Accordion";
import { SocialLinks } from "@/components/shell/SocialLinks";
import { isLocale } from "@/i18n/routing";
import { getSiteSettings } from "@/lib/settings";
import { contactTopics } from "@/lib/validation/forms";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ topic?: string | string[]; order?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contact" });
  return pageMetadata({ locale, path: "/contact", title: t("metaTitle"), description: t("metaDescription") });
}

const FAQ = ["buy", "cds", "licensing", "download", "ai"] as const;

/** Contact and FAQ (FR-CONT-01 to 10). */
export default async function ContactPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const query = await searchParams;
  const topicRaw = Array.isArray(query.topic) ? query.topic[0] : query.topic;
  const initialTopic = contactTopics.find((value) => value === topicRaw) ?? (topicRaw === "licensing" ? "licensing" : undefined);
  const askOrder = initialTopic === "download" || Boolean(query.order);

  const [t, settings] = await Promise.all([getTranslations("contact"), getSiteSettings()]);
  const openFaq = topicRaw === "licensing" ? "licensing" : undefined;

  return (
    <div className="container-page section grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="flex flex-col gap-10">
        <header className="flex flex-col gap-3">
          <h1 className="type-display">{t("title")}</h1>
          <p className="text-lg text-soft">{t("intro")}</p>
        </header>

        <section id="licensing-faq" aria-labelledby="faq-title" className="flex scroll-mt-28 flex-col gap-4">
          <h2 id="faq-title" className="type-h2">
            {t("faqTitle")}
          </h2>
          <Accordion
            defaultValue={openFaq}
            items={FAQ.map((key) => ({
              value: key,
              title: t(`faq.${key}.q` as "faq.buy.q"),
              content: <p>{t(`faq.${key}.a` as "faq.buy.a")}</p>,
            }))}
          />
        </section>

        <section aria-labelledby="form-title" className="flex flex-col gap-4">
          <h2 id="form-title" className="type-h2">
            {t("formTitle")}
          </h2>
          <ContactForm initialTopic={initialTopic} askOrderNumber={askOrder} />
        </section>
      </div>

      <aside className="flex flex-col gap-8 lg:pt-2">
        <section aria-labelledby="direct-title" className="card-surface flex flex-col gap-3 p-6">
          <h2 id="direct-title" className="type-h3">
            {t("directTitle")}
          </h2>
          <p className="text-soft">{t("directName")}</p>
          <p className="text-soft">{t("directCountry")}</p>
          {settings.contactEmail ? (
            <a href={`mailto:${settings.contactEmail}`} className="font-heading font-medium text-accent-hover hover:underline">
              {settings.contactEmail}
            </a>
          ) : (
            <p className="text-soft">{t("directEmailSoon")}</p>
          )}
        </section>

        <section aria-labelledby="platforms-title" className="card-surface flex flex-col gap-3 p-6">
          <h2 id="platforms-title" className="type-h3">
            {t("platformsTitle")}
          </h2>
          <SocialLinks social={settings.social} />
        </section>
      </aside>
    </div>
  );
}
