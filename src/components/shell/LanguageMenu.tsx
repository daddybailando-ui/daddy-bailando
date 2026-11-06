"use client";

import { DropdownMenu } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/cn";

/** Language menu (FR-I18N-03): shows the current code, lists the four languages. */
export function LanguageMenu({ className }: { className?: string }) {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();

  function choose(next: Locale) {
    if (next === locale) return;
    trackEvent("language_changed", { to: next });
    router.replace(pathname, { locale: next });
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`${t("common.language")}: ${t(`languages.${locale}`)}`}
        className={cn(
          "inline-flex min-h-12 items-center gap-1 rounded-pill px-3 font-heading text-[0.9375rem] font-medium uppercase text-ink",
          "transition-colors duration-150 hover:bg-raised active:bg-surface",
          className,
        )}
      >
        <span aria-hidden="true">{locale}</span>
        <ChevronDown className="size-4 text-soft" strokeWidth={1.5} aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-[75] min-w-44 rounded-card border border-line bg-raised p-1 anim-fade"
        >
          {locales.map((code) => (
            <DropdownMenu.Item
              key={code}
              lang={code}
              onSelect={() => choose(code)}
              className={cn(
                "flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-input px-3 text-base text-ink outline-none",
                "data-[highlighted]:bg-surface",
              )}
            >
              {t(`languages.${code}`)}
              {code === locale ? (
                <Check className="size-5 text-accent" strokeWidth={1.5} aria-hidden="true" />
              ) : null}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
