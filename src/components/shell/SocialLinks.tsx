import { getTranslations } from "next-intl/server";
import type { SocialKey } from "@/lib/social";
import { SOCIAL_ORDER } from "@/lib/social";
import { ExternalMark } from "@/components/ui/ExternalMark";
import { PlatformIcon } from "./PlatformIcon";

/** Platform profile links from settings (FR-CONT-07, FR-FOOT-05). Only platforms with a URL are shown. */
export async function SocialLinks({ social }: { social: Partial<Record<SocialKey, string>> }) {
  const [t, common] = await Promise.all([getTranslations("platforms"), getTranslations("common")]);
  const platforms = SOCIAL_ORDER.filter((key) => Boolean(social[key]));
  if (platforms.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {platforms.map((key) => (
        <li key={key}>
          <a
            href={social[key]}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center gap-3 text-soft transition-colors duration-150 hover:text-ink hover:underline"
          >
            <PlatformIcon platform={key} className="size-5" />
            {t(key)}
            <ExternalMark label={common("opensInNewTab")} />
          </a>
        </li>
      ))}
    </ul>
  );
}
