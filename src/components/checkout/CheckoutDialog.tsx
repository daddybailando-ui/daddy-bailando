"use client";

import { useId, useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Cover } from "@/components/ui/Cover";
import { Checkbox, FormField, Input, Select } from "@/components/ui/Field";
import { Dialog } from "@/components/ui/Overlay";
import { PriceTag } from "@/components/ui/Misc";
import { useToast } from "@/components/ui/Toast";
import { Link } from "@/i18n/navigation";
import { trackEvent } from "@/lib/analytics";
import type { ProviderName } from "@/lib/payments/types";
import { computeTotals } from "@/lib/shop/pricing";
import { startCheckout } from "@/lib/shop/checkout-client";
import type { SongFormat, SongSummary } from "@/lib/types";
import type { VatMode } from "./CheckoutProvider";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Errors = { email?: string; consent?: string };

/**
 * Checkout dialog (FR-SHOP-02): email, the format as offered for the song, the required box for the
 * terms and the download rules, and the price with the VAT note. The payment itself happens on the
 * provider's page, so no card data touches the portal (FR-SHOP-04). The price shown here is only a
 * display; the server decides what is charged.
 */
export function CheckoutDialog({
  song,
  initialFormat,
  providers,
  vat,
  onClose,
}: {
  song: SongSummary;
  initialFormat: SongFormat | undefined;
  providers: ReadonlyArray<ProviderName>;
  vat: VatMode;
  onClose: () => void;
}) {
  const t = useTranslations("checkout");
  const songT = useTranslations("song");
  const common = useTranslations("common");
  const locale = useLocale();
  const toast = useToast();
  const ids = { email: useId(), format: useId(), consent: useId() };

  const [format, setFormat] = useState<SongFormat | undefined>(initialFormat ?? song.formats[0]);
  const auth = useAuth();
  // A signed-in buyer's receipt goes to the account address; the server uses the session's own address.
  const accountEmail = auth.signedIn ? auth.email : null;
  const [email, setEmail] = useState(accountEmail ?? "");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<ProviderName | null>(null);
  const [unavailable, setUnavailable] = useState(providers.length === 0 || song.formats.length === 0);

  const totals = computeTotals(song.priceCents, vat.ratePercent, true);

  async function submit(provider: ProviderName) {
    if (busy) return;
    const next: Errors = {};
    if (!EMAIL.test(email.trim())) next.email = t("emailError");
    if (!consent) next.consent = t("consentError");
    setErrors(next);
    if (next.email || next.consent || !format) return;

    setBusy(provider);
    trackEvent("buy_pressed", { song: song.catalogueId, format });
    const result = await startCheckout({
      kind: "songs",
      items: [{ songId: song.id, format }],
      email: email.trim(),
      consent: true,
      provider,
      locale,
    });
    if (result.ok) {
      trackEvent("checkout_started", { song: song.catalogueId });
      window.location.assign(result.url);
      return;
    }
    setBusy(null);
    if (result.reason === "unauthorized") {
      onClose();
      auth.openSignIn({ type: "buy", song, ...(format ? { format } : {}) });
      return;
    }
    if (result.reason === "invalid") {
      setErrors({ email: t("emailError") });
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
          ? t("notForSale")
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
      title={t("title", { title: song.title })}
      description={t("description")}
      closeLabel={common("close")}
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-col gap-5"
        data-testid="checkout-form"
      >
        <div className="flex items-center gap-3">
          <span className="size-14 shrink-0 overflow-hidden rounded-input">
            <Cover
              coverKey={song.coverKey}
              title={song.title}
              sizes="56px"
              className="rounded-input"
            />
          </span>
          <p className="min-w-0 text-soft">
            <span className="block truncate font-heading font-semibold text-ink">{song.title}</span>
            <span className="type-small block truncate">{song.style}</span>
          </p>
        </div>

        {song.formats.length > 1 ? (
          <FormField label={t("format")} htmlFor={ids.format}>
            <Select
              id={ids.format}
              value={format}
              onChange={(event) => setFormat(event.target.value as SongFormat)}
              disabled={busy !== null}
            >
              {song.formats.map((value) => (
                <option key={value} value={value}>
                  {songT(`formats.${value}`)}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}

        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4">
          <span className="text-soft">{t("total")}</span>
          <span className="text-right">
            <PriceTag cents={totals.totalCents} locale={locale} className="text-xl" />
            <span className="type-small block text-soft">
              {t("vatIncluded", { rate: vat.ratePercent })}
            </span>
          </span>
        </div>

        {unavailable ? (
          <>
            <p
              role="status"
              className="rounded-card border border-warning p-4 text-warning"
              data-testid="checkout-unavailable"
            >
              {t("unavailable")}
            </p>
            <Button type="button" variant="secondary" onClick={onClose}>
              {common("close")}
            </Button>
          </>
        ) : (
          <>
            <FormField
              label={t("email")}
              htmlFor={ids.email}
              hint={t("emailHint")}
              error={errors.email}
              required
            >
              <Input
                id={ids.email}
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                readOnly={accountEmail !== null}
                invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? `${ids.email}-error` : `${ids.email}-hint`}
                disabled={busy !== null}
                maxLength={254}
              />
            </FormField>

            <div>
              <Checkbox
                id={ids.consent}
                checked={consent}
                onCheckedChange={setConsent}
                invalid={Boolean(errors.consent)}
                disabled={busy !== null}
                label={t.rich("consent", {
                  terms: (chunks) => (
                    <Link
                      href="/terms"
                      target="_blank"
                      className="underline underline-offset-4 hover:text-accent-hover"
                    >
                      {chunks}
                    </Link>
                  ),
                })}
              />
              {errors.consent ? (
                <p role="alert" className="type-small text-error">
                  {errors.consent}
                </p>
              ) : null}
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
