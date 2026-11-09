"use client";

import { useLocale, useTranslations } from "next-intl";
import { Chip } from "@/components/ui/Chip";
import { Switch } from "@/components/ui/Field";
import { Link } from "@/i18n/navigation";
import { languageName } from "@/lib/language";
import { AVAILABLE, type Available, type LibraryFacets, type LibraryQuery } from "@/lib/library/params";
import { useLibrary } from "./LibraryProvider";

function toggle<T>(list: ReadonlyArray<T>, value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** FR-LIB-03: the filter choices. Used in the sidebar and in the phone bottom sheet. */
export function FilterGroups({ facets }: { facets: LibraryFacets }) {
  const t = useTranslations("library");
  const locale = useLocale();
  const { query, apply } = useLibrary();
  const change = (patch: Partial<LibraryQuery>) => apply({ ...query, ...patch });

  const availableLabel: Record<Available, string> = {
    stream: t("availableStream"),
    download: t("availableDownload"),
    cd: t("availableCd"),
  };

  const groups: Array<{
    key: string;
    title: string;
    options: Array<{ value: string; label: string; selected: boolean; onToggle: () => void }>;
  }> = [
    {
      key: "style",
      title: t("groupStyle"),
      options: facets.styles.map((value) => ({
        value,
        label: value,
        selected: query.style.some((item) => item.toLowerCase() === value.toLowerCase()),
        onToggle: () =>
          change({
            style: query.style.some((item) => item.toLowerCase() === value.toLowerCase())
              ? query.style.filter((item) => item.toLowerCase() !== value.toLowerCase())
              : [...query.style, value],
          }),
      })),
    },
    {
      key: "mood",
      title: t("groupMood"),
      options: facets.moods.map((value) => ({
        value,
        label: value,
        selected: query.mood.some((item) => item.toLowerCase() === value.toLowerCase()),
        onToggle: () =>
          change({
            mood: query.mood.some((item) => item.toLowerCase() === value.toLowerCase())
              ? query.mood.filter((item) => item.toLowerCase() !== value.toLowerCase())
              : [...query.mood, value],
          }),
      })),
    },
    {
      key: "language",
      title: t("groupLanguage"),
      options: facets.languages.map((value) => ({
        value,
        label: languageName(value, locale),
        selected: query.language.includes(value),
        onToggle: () => change({ language: toggle(query.language, value) }),
      })),
    },
    {
      key: "year",
      title: t("groupYear"),
      options: facets.years.map((value) => ({
        value: String(value),
        label: String(value),
        selected: query.year.includes(value),
        onToggle: () => change({ year: toggle(query.year, value) }),
      })),
    },
    {
      key: "available",
      title: t("groupAvailable"),
      options: AVAILABLE.map((value) => ({
        value,
        label: availableLabel[value],
        selected: query.available.includes(value),
        onToggle: () => change({ available: toggle(query.available, value) }),
      })),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {groups
        .filter((group) => group.options.length > 0)
        .map((group) => (
          <fieldset key={group.key} className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 font-heading text-base font-semibold text-ink">{group.title}</legend>
            <div className="flex flex-wrap gap-2">
              {group.options.map((option) => (
                <Chip key={option.value} selected={option.selected} onClick={option.onToggle}>
                  {option.label}
                </Chip>
              ))}
            </div>
          </fieldset>
        ))}
      {facets.collections.length > 0 ? (
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="mb-2 font-heading text-base font-semibold text-ink">{t("groupCollection")}</h3>
          <div className="flex flex-wrap gap-2">
            {facets.collections.map((collection) => (
              <Link
                key={collection.slug}
                href={`/collections/${collection.slug}`}
                className="inline-flex min-h-8 items-center rounded-pill border border-line bg-raised px-3 text-sm text-soft transition-colors duration-150 hover:border-accent hover:text-accent-hover active:bg-surface"
              >
                {collection.title}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
      <Switch
        label={t("allVersions")}
        checked={query.allVersions}
        onCheckedChange={(checked) => change({ allVersions: checked })}
      />
    </div>
  );
}
