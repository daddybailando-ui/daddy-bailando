"use client";

import { useId, useState, type FormEvent } from "react";
import { Lock, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import type { CheckoutItem, VatMode } from "@/components/checkout/CheckoutProvider";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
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
import type { SongFormat } from "@/lib/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Errors = { email?: string; consent?: string };

export function CartCheckoutDialog({
  items,
  providers,
  vat,
  source,
  onItemsChange,
  onClearCart,
  onClose,
}: {
  items: ReadonlyArray<CheckoutItem>;
  providers: ReadonlyArray<ProviderName>;
  vat: VatMode;
  source: "cart" | "selection";
  onItemsChange: (items: ReadonlyArray<CheckoutItem>, source: "cart" | "selection") => void;
  onClearCart: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("checkout");
  const songT = useTranslations("song");
  const common = useTranslations("common");
  const locale = useLocale();
  const toast = useToast();
  const auth = useAuth();
  const ids = { email: useId(), consent: useId() };

  const accountEmail = auth.signedIn ? auth.email : null;
  const [email, setEmail] = useState(accountEmail ?? "");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<ProviderName | null>(null);
  const [unavailable, setUnavailable] = useState(
    providers.length === 0 || items.some((item) => item.song.formats.length === 0),
  );

  const totalCents = items.reduce(
    (total, item) => total + computeTotals(item.song.priceCents, vat.ratePercent, true).totalCents,
    0,
  );

  function updateFormat(songId: string, format: SongFormat) {
    onItemsChange(
      items.map((item) => (item.song.id === songId ? { ...item, format } : item)),
      source,
    );
  }

  async function submit(provider: ProviderName) {
    if (busy) return;
    const next: Errors = {};
    if (!EMAIL.test(email.trim())) next.email = t("emailError");
    if (!consent) next.consent = t("consentError");
    setErrors(next);
    if (next.email || next.consent || items.length === 0) return;

    setBusy(provider);
    for (const item of items) {
      trackEvent("buy_pressed", { song: item.song.catalogueId, format: item.format });
    }
    const result = await startCheckout({
      kind: "songs",
      items: items.map(({ song, format }) => ({ songId: song.id, format })),
      email: email.trim(),
      consent: true,
      provider,
      locale,
    });
    if (result.ok) {
      for (const item of items) trackEvent("checkout_started", { song: item.song.catalogueId });
      if (source === "cart") onClearCart();
      window.location.assign(result.url);
      return;
    }

    setBusy(null);
    if (result.reason === "unauthorized") {
      onClose();
      auth.openSignIn({ type: "buy-many", items, ...(source === "cart" ? { source } : {}) });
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
    toast.show(
      result.reason === "limited"
        ? t("limited")
        : result.reason === "not_for_sale"
          ? t("notForSale")
          : result.reason === "album_only"
            ? t("albumOnly")
          : songT("checkoutFailed"),
      "error",
    );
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
      title={t("cartTitle")}
      description={t("cartDescription")}
      closeLabel={common("close")}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" data-testid="cart-checkout-form">
        <ul className="flex max-h-72 flex-col gap-3 overflow-y-auto">
          {items.map(({ song, format }) => (
            <li key={song.id} className="flex items-center gap-3 rounded-input border border-line p-3">
              <span className="size-12 shrink-0 overflow-hidden rounded-input">
                <Cover coverKey={song.coverKey} title={song.title} sizes="48px" className="rounded-input" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-heading font-semibold text-ink">{song.title}</p>
                {song.formats.length > 1 ? (
                  <Select
                    aria-label={t("formatForSong", { title: song.title })}
                    value={format}
                    onChange={(event) => updateFormat(song.id, event.target.value as SongFormat)}
                    disabled={busy !== null}
                    className="mt-1 min-h-10 text-sm"
                  >
                    {song.formats.map((value) => (
                      <option key={value} value={value}>
                        {songT(`formats.${value}`)}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <p className="type-small text-soft">{songT(`formats.${format}`)}</p>
                )}
              </div>
              <PriceTag cents={song.priceCents} locale={locale} className="shrink-0" />
              <Tooltip label={t("removeItem", { title: song.title })}>
              <button
                type="button"
                aria-label={t("removeItem", { title: song.title })}
                disabled={busy !== null}
                onClick={() => onItemsChange(items.filter((item) => item.song.id !== song.id), source)}
                className="flex size-10 shrink-0 items-center justify-center rounded-pill text-soft hover:bg-raised hover:text-ink disabled:opacity-45"
              >
                <Trash2 className="size-5" strokeWidth={1.5} aria-hidden="true" />
              </button>
              </Tooltip>
            </li>
          ))}
        </ul>

        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4">
          <span className="text-soft">{t("total")}</span>
          <span className="text-right">
            <PriceTag cents={totalCents} locale={locale} className="text-xl" />
            <span className="type-small block text-soft">
              {t("vatIncluded", { rate: vat.ratePercent })}
            </span>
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
            <FormField label={t("email")} htmlFor={ids.email} hint={t("emailHint")} error={errors.email} required>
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
                    <Link href="/terms" target="_blank" className="underline underline-offset-4 hover:text-accent-hover">
                      {chunks}
                    </Link>
                  ),
                })}
              />
              {errors.consent ? <p role="alert" className="type-small text-error">{errors.consent}</p> : null}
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
