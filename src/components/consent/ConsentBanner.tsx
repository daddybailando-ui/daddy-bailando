"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { consentCookie, parseConsent, type ConsentChoice } from "@/lib/consent";

const ConsentDialog = dynamic(() => import("./ConsentDialog"));

const CHANGE_EVENT = "db-consent-change";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

function readChoice(): ConsentChoice | null {
  return parseConsent(document.cookie);
}

/** The visitor's current choice; `null` until they decide (the server render counts as undecided). */
export function useConsentChoice(): ConsentChoice | null {
  return useSyncExternalStore(subscribe, readChoice, () => null);
}

/**
 * Cookie notice (PRD section 15). The banner only appears when an optional service such as ads is
 * switched on and no choice has been made. The footer's "Cookie settings" opens the same choice in
 * a dialog at any time.
 */
export function ConsentBanner({ optionalServices }: { optionalServices: boolean }) {
  const t = useTranslations("consent");
  const choice = useConsentChoice();
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    const open = () => setDialogOpen(true);
    window.addEventListener("open-cookie-settings", open);
    return () => window.removeEventListener("open-cookie-settings", open);
  }, []);

  const decide = useCallback((next: ConsentChoice) => {
    document.cookie = consentCookie(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
    setDialogOpen(false);
  }, []);

  const showBanner = optionalServices && choice === null && !dialogOpen;

  return (
    <>
      {showBanner ? (
        <section
          aria-label={t("title")}
          data-testid="consent-banner"
          className="fixed inset-x-3 z-[70] mx-auto flex max-w-3xl flex-col gap-4 rounded-card border border-line bg-surface p-5 md:flex-row md:items-center"
          style={{ bottom: "calc(var(--player-space) + var(--safe-bottom) + 0.75rem)" }}
        >
          <p className="flex-1 text-soft">
            {t("bannerText")}{" "}
            <Link href="/cookies" className="text-ink underline">
              {t("learnMore")}
            </Link>
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => decide("rejected")}>
              {t("reject")}
            </Button>
            <Button variant="primary" onClick={() => decide("accepted")}>
              {t("accept")}
            </Button>
          </div>
        </section>
      ) : null}

      {dialogOpen ? (
        <ConsentDialog
          optionalServices={optionalServices}
          choice={choice}
          onChoose={decide}
          onClose={() => setDialogOpen(false)}
        />
      ) : null}
    </>
  );
}
