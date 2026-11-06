"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, Download, MessageCircle, Share2, ThumbsUp } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Overlay";
import { useToast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";

type ShareButtonProps = {
  title: string;
  slug: string;
  catalogueId: string;
  /** Full address of the song page. */
  pageUrl: string;
  /** Full short link built from SITE_URL (FR-SONG-06); null until the song has a code. */
  shortUrl: string | null;
};

function CopyRow({
  label,
  value,
  copyLabel,
  copiedLabel,
  onCopied,
}: {
  label: string;
  value: string;
  copyLabel: string;
  copiedLabel: string;
  onCopied: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const t = useTranslations("song");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied();
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.show(t("copyFailed"), "error");
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-base font-medium text-ink">{label}</p>
      <div className="flex items-center gap-2">
        <input
          readOnly
          value={value}
          aria-label={label}
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-12 min-w-0 flex-1 rounded-input border border-line bg-raised px-3.5 text-base text-ink transition-colors duration-150 hover:border-soft focus-visible:border-focus"
        />
        <Button variant="secondary" size="lg" onClick={copy} aria-label={`${copyLabel}: ${label}`}>
          {copied ? <Check className="size-5" strokeWidth={1.5} aria-hidden="true" /> : <Copy className="size-5" strokeWidth={1.5} aria-hidden="true" />}
          <span>{copied ? copiedLabel : copyLabel}</span>
        </Button>
      </div>
    </div>
  );
}

/**
 * Share dialog (FR-SONG-06): copy link, WhatsApp, Facebook, the short link and a downloadable QR
 * code. The QR code points at the short link with `?src=qr` so scans are counted as such.
 */
export function ShareButton({ title, slug, catalogueId, pageUrl, shortUrl }: ShareButtonProps) {
  const t = useTranslations("song");
  const common = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  const qrTarget = shortUrl ? `${shortUrl}?src=qr` : pageUrl;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void import("qrcode")
      .then((module) => module.toDataURL(qrTarget, { width: 512, margin: 2, errorCorrectionLevel: "M" }))
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, qrTarget]);

  function track(channel: string) {
    trackEvent("share_used", { song: catalogueId, channel });
  }

  const message = `${title} ${shortUrl ?? pageUrl}`;
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(message)}`;
  const facebook = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`;

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Share2 className="size-5" strokeWidth={1.5} aria-hidden="true" />
        {t("share")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t("shareTitle", { title })}
        closeLabel={common("close")}
      >
        <div className="flex flex-col gap-5">
          <CopyRow
            label={t("copyLink")}
            value={pageUrl}
            copyLabel={common("copy")}
            copiedLabel={common("copied")}
            onCopied={() => track("copy")}
          />
          {shortUrl ? (
            <CopyRow
              label={t("shortLink")}
              value={shortUrl}
              copyLabel={common("copy")}
              copiedLabel={common("copied")}
              onCopied={() => track("short_link")}
            />
          ) : null}

          <div className="flex flex-wrap gap-3">
            <Button href={whatsapp} external variant="secondary" onClick={() => track("whatsapp")}>
              <MessageCircle className="size-5" strokeWidth={1.5} aria-hidden="true" />
              {t("whatsapp")}
            </Button>
            <Button href={facebook} external variant="secondary" onClick={() => track("facebook")}>
              <ThumbsUp className="size-5" strokeWidth={1.5} aria-hidden="true" />
              {t("facebook")}
            </Button>
          </div>

          <div className="flex items-center gap-4 rounded-card border border-line bg-raised p-4">
            <div className="size-32 shrink-0 overflow-hidden rounded-input bg-ink">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element -- a generated data address, nothing to optimise
                <img src={qr} alt={t("qrAlt", { title })} width={128} height={128} className="size-full" />
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col items-start gap-2">
              <p className="type-small text-soft">{t("qrHint")}</p>
              {qr ? (
                <a
                  href={qr}
                  download={`${slug}-qr.png`}
                  onClick={() => track("qr_download")}
                  className={buttonClasses("secondary", "md")}
                >
                  <Download className="size-5" strokeWidth={1.5} aria-hidden="true" />
                  {t("downloadQr")}
                </a>
              ) : (
                <Button variant="secondary" disabled loading>
                  {t("downloadQr")}
                </Button>
              )}
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
