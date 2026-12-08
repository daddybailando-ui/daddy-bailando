"use client";

import { useRef, useState } from "react";
import { DropdownMenu } from "radix-ui";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { accountInitial, accountLabel, safeAvatarUrl } from "@/lib/auth/display-name";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";

const ITEM =
  "flex min-h-12 w-full cursor-pointer items-center rounded-input px-3 text-left text-base text-ink outline-none data-[highlighted]:bg-surface";

/** Signed-in header control (FR-ACC-01, FR-ACC-02): picture or letter, first name on desktop, account menu. */
export function AccountMenu({
  name,
  email,
  avatarUrl,
}: {
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const signOutRef = useRef<HTMLFormElement>(null);
  const label = accountLabel(name, email);
  const initial = accountInitial(label);
  const picture = safeAvatarUrl(avatarUrl);
  const signOutTarget = locale === "en" ? "/" : `/${locale}`;

  function go(href: "/account" | "/account/playlists" | "/account/downloads" | "/account/orders") {
    router.push(href);
  }

  return (
    <DropdownMenu.Root>
      <Tooltip label={t("nav.account")} side="bottom">
      <DropdownMenu.Trigger
        aria-label={label ? t("nav.accountMenu", { name: label }) : t("nav.account")}
        className={cn(
          "inline-flex min-h-12 max-w-48 items-center gap-2 rounded-pill px-1 text-ink",
          "transition-colors duration-150 hover:bg-raised active:bg-surface",
          "lg:px-2",
        )}
      >
        <Avatar picture={picture} initial={initial} />
        {label ? (
          <span className="hidden max-w-32 min-w-0 truncate font-heading text-[0.9375rem] font-medium lg:inline">{label}</span>
        ) : null}
      </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-[75] min-w-44 rounded-card border border-line bg-raised p-1 anim-fade"
        >
          <DropdownMenu.Item className={ITEM} onSelect={() => go("/account")}>
            {t("nav.account")}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} onSelect={() => go("/account/playlists")}>
            {t("account.nav.playlists")}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} onSelect={() => go("/account/downloads")}>
            {t("account.nav.downloads")}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} onSelect={() => go("/account/orders")}>
            {t("account.nav.orders")}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} onSelect={() => signOutRef.current?.requestSubmit()}>
            {t("account.signOut")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
      <form ref={signOutRef} action={`/auth/signout?to=${encodeURIComponent(signOutTarget)}`} method="post" className="hidden" />
    </DropdownMenu.Root>
  );
}

function Avatar({ picture, initial }: { picture: string | null; initial: string }) {
  const [failedPicture, setFailedPicture] = useState<string | null>(null);
  const failed = picture !== null && failedPicture === picture;

  if (picture && !failed) {
    return (
      // The button already names the account. The picture is decoration.
      <img
        src={picture}
        alt=""
        width={32}
        height={32}
        className="size-8 rounded-pill object-cover"
        onError={() => setFailedPicture(picture)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-accent-tint font-heading text-sm font-medium text-ink"
    >
      {initial}
    </span>
  );
}
