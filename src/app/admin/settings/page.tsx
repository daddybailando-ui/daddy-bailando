import { DbNotice } from "@/components/admin/DbRequired";
import { PartnerLogo } from "@/components/ui/Cards";
import { requireAdmin } from "@/lib/admin/auth";
import { partnerLogoUrl } from "@/lib/media";
import { fullPlayTestAccounts } from "@/lib/player/entitlement";
import { getSiteSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Read-only settings overview until the full editor ships. Values come from env and the settings table. */
export default async function AdminSettingsPage() {
  await requireAdmin("settings");
  const settings = await getSiteSettings();
  const testAccountCount = fullPlayTestAccounts().size;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="type-h1">Settings and partners</h1>
      <DbNotice />
      <dl className="grid max-w-2xl grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3">
        <dt className="text-soft">Site URL</dt>
        <dd className="break-all">{settings.siteUrl}</dd>
        <dt className="text-soft">Contact email</dt>
        <dd>{settings.contactEmail ?? "—"}</dd>
        <dt className="text-soft">Full songs</dt>
        <dd>Active subscription or a paid purchase of that track. Signing in alone plays the 30-second preview.</dd>
        <dt className="text-soft">FULL_PLAY_TEST_ACCOUNTS</dt>
        <dd>{testAccountCount === 0 ? "none" : `${testAccountCount} test email${testAccountCount === 1 ? "" : "s"}`}</dd>
        <dt className="text-soft">Guest full play (not used for audio)</dt>
        <dd>{settings.guestFullPlay ? "on" : "off"}</dd>
        <dt className="text-soft">Signed-in full play (not used for audio)</dt>
        <dd>{settings.memberFullPlay ? "on" : "off"}</dd>
        <dt className="text-soft">Buying needs a sign-in</dt>
        <dd>{settings.requireSignInToBuy ? "on" : "off (guest checkout)"}</dd>
        <dt className="text-soft">Preview seconds</dt>
        <dd className="type-numbers">{settings.previewSeconds}</dd>
        <dt className="text-soft">Download expiry / limit</dt>
        <dd className="type-numbers">
          {settings.downloadExpiryDays} days / {settings.downloadLimit}
        </dd>
        <dt className="text-soft">Prices include VAT</dt>
        <dd>
          {settings.pricesIncludeVat ? "yes" : "no"} ({settings.vatRatePercent}%)
        </dd>
        <dt className="text-soft">CD orders</dt>
        <dd>{settings.cdOrdersOpen ? "open" : "closed"}</dd>
        <dt className="text-soft">Ads</dt>
        <dd>{settings.adsEnabled ? "on" : "off"}</dd>
        <dt className="text-soft">Singer offerings</dt>
        <dd>{settings.singerOfferings.join(", ") || "—"}</dd>
        <dt className="text-soft">Social links set</dt>
        <dd>{Object.keys(settings.social).filter((key) => settings.social[key as keyof typeof settings.social]).join(", ") || "—"}</dd>
      </dl>
      <section aria-labelledby="partners-heading" className="flex max-w-2xl flex-col gap-3">
        <h2 id="partners-heading" className="type-h2">
          Partners
        </h2>
        {settings.partners.length === 0 ? (
          <p className="text-soft">none yet</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {settings.partners.map((partner) => {
              const logo = partnerLogoUrl(partner.logoKey);
              return (
                <li key={partner.id} className="card-surface flex items-center gap-4 p-4">
                  {logo ? (
                    <span className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-input border border-line bg-bg p-1.5">
                      <PartnerLogo src={logo} alt={`${partner.name} logo`} className="max-h-full max-w-full" />
                    </span>
                  ) : (
                    <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-input border border-line text-xs text-soft">
                      no logo
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="font-heading font-semibold">{partner.name}</p>
                    <p className="type-small text-soft">{partner.type}</p>
                    <a
                      href={partner.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="type-small break-all text-accent-hover hover:underline"
                    >
                      {partner.url}
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p className="text-soft">Change these through the settings table or environment variables for now.</p>
    </div>
  );
}
