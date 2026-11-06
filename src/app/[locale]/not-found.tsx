import { useTranslations } from "next-intl";
import { BrandBadge } from "@/components/ui/BrandBadge";
import { Button } from "@/components/ui/Button";
import { SearchBox } from "@/components/ui/SearchBox";

/** 404: friendly message, the search box and links to Songs and Home, no technical text. */
export default function NotFound() {
  const t = useTranslations("errors");
  return (
    <div className="container-page section flex flex-col items-start gap-6">
      <BrandBadge alt={t("logoAlt")} />
      <h1 className="type-h1">{t("notFoundTitle")}</h1>
      <p className="type-lead measure text-soft">{t("notFoundText")}</p>
      <SearchBox className="w-full max-w-xl" />
      <div className="flex flex-wrap gap-3">
        <Button href="/" size="lg">
          {t("goHome")}
        </Button>
        <Button href="/songs" variant="secondary" size="lg">
          {t("goSongs")}
        </Button>
      </div>
    </div>
  );
}
