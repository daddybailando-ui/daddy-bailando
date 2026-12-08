"use client";

import { useId, useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Checkbox, FormField, Input } from "@/components/ui/Field";
import { Dialog } from "@/components/ui/Overlay";
import { PriceTag } from "@/components/ui/Misc";
import { useToast } from "@/components/ui/Toast";
import { Link } from "@/i18n/navigation";
import type { ProviderName } from "@/lib/payments/types";
import { ALBUM_PRICE_CENTS } from "@/lib/shop/prices";
import { startCheckout } from "@/lib/shop/checkout-client";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function AlbumCheckoutDialog({
  albumSlug,
  albumTitle,
  providers,
  onClose,
}: {
  albumSlug: string;
  albumTitle: string;
  providers: ReadonlyArray<ProviderName>;
  onClose: () => void;
}) {
  const t = useTranslations("checkout");
  const common = useTranslations("common");
  const songT = useTranslations("song");
  const locale = useLocale();
  const auth = useAuth();
  const toast = useToast();
  const ids = { email: useId(), consent: useId() };
  const accountEmail = auth.signedIn ? auth.email : null;
  const [email, setEmail] = useState(accountEmail ?? "");
  const [consent, setConsent] = useState(false);
  const [emailError, setEmailError] = useState<string | undefined>();
  const [consentError, setConsentError] = useState(false);
  const [busy, setBusy] = useState<ProviderName | null>(null);
  const [unavailable, setUnavailable] = useState(providers.length === 0);

  async function submit(provider: ProviderName) {
    if (busy) return;
    const validEmail = EMAIL.test(email.trim());
    setEmailError(validEmail ? undefined : t("emailError"));
    setConsentError(!consent);
    if (!validEmail || !consent) return;

    setBusy(provider);
    const result = await startCheckout({
      kind: "album",
      albumSlug,
      email: email.trim(),
      consent: true,
      provider,
      locale,
    });
    if (result.ok) {
      window.location.assign(result.url);
      return;
    }

    setBusy(null);
    if (result.reason === "unauthorized") {
      onClose();
      auth.openSignIn({ type: "buy-album", albumSlug, albumTitle });
      return;
    }
    if (result.reason === "invalid") {
      setEmailError(t("emailError"));
      return;
    }
    if (result.reason === "unavailable") {
      setUnavailable(true);
      return;
    }
    const message =
      result.reason === "limited"
        ? t("limited")
        : result.reason === "album_only"
          ? t("albumOnly")
          : result.reason === "not_for_sale"
            ? t("albumUnavailable")
            : songT("checkoutFailed");
    toast.show(message, "error");
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const first = providers[0];
    if (first) void submit(first);
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title={t("albumTitle", { title: albumTitle })}
      description={t("albumDescription")}
      closeLabel={common("close")}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4">
          <span className="font-heading font-semibold text-ink">{albumTitle}</span>
          <span className="text-right">
            <PriceTag cents={ALBUM_PRICE_CENTS} locale={locale} className="text-xl" />
            <span className="type-small block text-soft">{t("albumDownload")}</span>
          </span>
        </div>

        {unavailable ? (
          <>
            <p role="status" className="rounded-card border border-warning p-4 text-warning" data-testid="checkout-unavailable">
              {t("unavailable")}
            </p>
            <Button type="button" variant="secondary" onClick={onClose}>
              {common("close")}
            </Button>
          </>
        ) : (
          <>
            <FormField label={t("email")} htmlFor={ids.email} hint={t("emailHint")} error={emailError} required>
              <Input
                id={ids.email}
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                readOnly={accountEmail !== null}
                invalid={Boolean(emailError)}
                aria-describedby={emailError ? `${ids.email}-error` : `${ids.email}-hint`}
                disabled={busy !== null}
                maxLength={254}
              />
            </FormField>

            <div>
              <Checkbox
                id={ids.consent}
                checked={consent}
                onCheckedChange={setConsent}
                invalid={consentError}
                disabled={busy !== null}
                label={t.rich("consent", {
                  terms: (chunks) => (
                    <Link href="/terms" target="_blank" className="underline underline-offset-4 hover:text-accent-hover">
                      {chunks}
                    </Link>
                  ),
                })}
              />
              {consentError ? <p role="alert" className="type-small text-error">{t("consentError")}</p> : null}
            </div>

            <div className="flex flex-col gap-3">
              {providers.map((provider, index) => (
                <Button
                  key={provider}
                  type={index === 0 ? "submit" : "button"}
                  variant={index === 0 ? "primary" : "secondary"}
                  size="lg"
                  loading={busy === provider}
                  disabled={busy !== null && busy !== provider}
                  onClick={index === 0 ? undefined : () => void submit(provider)}
                  className="w-full"
                  data-testid={`pay-${provider}`}
                >
                  {provider === "stripe" ? t("payStripe") : t("payPaypal")}
                </Button>
              ))}
            </div>
            <p className="type-small flex items-start gap-2 text-soft">
              <Lock className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              {t("secure")}
            </p>
          </>
        )}
      </form>
    </Dialog>
  );
}
