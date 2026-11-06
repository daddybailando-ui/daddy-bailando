import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { SearchBox } from "@/components/ui/SearchBox";

/** FR-SONG-14: a song that exists but is not published shows a not-available page with search. */
export default function SongNotAvailable() {
  const t = useTranslations("song");
  return (
    <div className="container-page section flex flex-col items-start gap-6" data-testid="song-unavailable">
      <div aria-hidden="true" className="h-[3px] w-12 logo-gradient" />
      <h1 className="type-h1">{t("unavailableTitle")}</h1>
      <p className="type-lead measure text-soft">{t("unavailableText")}</p>
      <SearchBox className="w-full max-w-xl" />
      <div className="flex flex-wrap gap-3">
        <Button href="/songs" size="lg" variant="secondary">
          {t("browseSongs")}
        </Button>
        <Button href="/" size="lg" variant="ghost">
          {t("backHome")}
        </Button>
      </div>
    </div>
  );
}
