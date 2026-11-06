"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { NotifyForm } from "@/components/forms/NotifyForm";
import { Button } from "@/components/ui/Button";
import { PlanCard } from "@/components/ui/Cards";
import { Dialog } from "@/components/ui/Overlay";
import { Segmented } from "@/components/ui/Segmented";
import { Accordion } from "@/components/ui/Accordion";
import { yearlySavingCents, type PlanView } from "@/lib/plans-shared";
import { formatMoney } from "@/lib/money";

type Period = "month" | "year";

/**
 * Subscribe plans UI (FR-SUB-02 to 09): period switch, two plan cards, notify-me for All-access in
 * Phase 1, comparison table and FAQ accordion. Prices come from the plans table on the server.
 */
export function PlanSwitcher({ plans }: { plans: ReadonlyArray<PlanView> }) {
  const t = useTranslations("subscribe");
  const common = useTranslations("common");
  const locale = useLocale();
  const [period, setPeriod] = useState<Period>("month");
  const [notifyOpen, setNotifyOpen] = useState(false);

  const free = plans.find((plan) => plan.key === "free") ?? plans[0];
  const paid = plans.find((plan) => plan.key === "all-access") ?? plans[1] ?? plans[0];
  const saving = paid ? yearlySavingCents(paid) : 0;

  const comparison = useMemo(() => {
    if (!free || !paid) return [];
    return [
      { key: "streaming", free: t("compare.previews"), paid: t("compare.full") },
      { key: "playlists", free: t("compare.playlistLimit", { count: free.playlistLimit ?? 0 }), paid: t("compare.unlimited") },
      { key: "early", free: t("compare.no"), paid: t("compare.yes") },
      { key: "discount", free: t("compare.no"), paid: t("compare.discount", { percent: paid.downloadDiscountPercent }) },
      { key: "ads", free: t("compare.yes"), paid: t("compare.no") },
    ];
  }, [free, paid, t]);

  function priceLabel(plan: PlanView): string {
    const cents = period === "month" ? plan.priceMonthCents : plan.priceYearCents;
    return cents === 0 ? t("freePrice") : formatMoney(cents, locale);
  }

  function featureLabels(plan: PlanView): string[] {
    return plan.features.map((key) => t(`features.${key}` as "features.previews"));
  }

  if (!free || !paid) return null;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col items-center gap-3">
        <Segmented
          label={t("periodLabel")}
          value={period}
          onChange={setPeriod}
          options={[
            { value: "month", label: t("monthly") },
            { value: "year", label: t("yearly") },
          ]}
        />
        {period === "year" && saving > 0 ? (
          <p className="type-small text-soft">{t("yearlySaving", { amount: formatMoney(saving, locale) })}</p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PlanCard
          name={t("plans.free")}
          priceLabel={priceLabel(free)}
          periodLabel={period === "month" ? t("perMonth") : t("perYear")}
          features={featureLabels(free)}
          action={
            <Button href="/songs" variant="secondary" className="w-full">
              {t("browseSongs")}
            </Button>
          }
        />
        <PlanCard
          name={t("plans.allAccess")}
          priceLabel={priceLabel(paid)}
          periodLabel={period === "month" ? t("perMonth") : t("perYear")}
          features={featureLabels(paid)}
          recommended
          recommendedLabel={t("recommended")}
          action={
            <Button type="button" className="w-full whitespace-normal py-2 text-center" onClick={() => setNotifyOpen(true)}>
              {t("notifyCta")}
            </Button>
          }
          note={t("vatNote")}
        />
      </div>

      <p className="measure text-center text-soft">{t("footnote")}</p>

      <section aria-labelledby="compare-title" className="flex flex-col gap-4">
        <h2 id="compare-title" className="type-h2">
          {t("compareTitle")}
        </h2>
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[480px] text-left">
            <caption className="sr-only">{t("compareTitle")}</caption>
            <thead className="bg-surface text-soft">
              <tr>
                <th scope="col" className="p-3">
                  {t("compare.feature")}
                </th>
                <th scope="col" className="p-3">
                  {t("plans.free")}
                </th>
                <th scope="col" className="p-3">
                  {t("plans.allAccess")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {comparison.map((row) => (
                <tr key={row.key}>
                  <th scope="row" className="p-3 font-medium text-ink">
                    {t(`compare.rows.${row.key}` as Parameters<typeof t>[0])}
                  </th>
                  <td className="p-3 text-soft">{row.free}</td>
                  <td className="p-3 text-soft">{row.paid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="faq-title" className="flex flex-col gap-4">
        <h2 id="faq-title" className="type-h2">
          {t("faqTitle")}
        </h2>
        <Accordion
          items={[1, 2, 3, 4, 5].map((n) => ({
            value: `q${n}`,
            title: t(`faq.q${n}` as Parameters<typeof t>[0]),
            content: <p>{t(`faq.a${n}` as Parameters<typeof t>[0])}</p>,
          }))}
        />
      </section>

      {notifyOpen ? (
        <Dialog
          open
          onOpenChange={setNotifyOpen}
          title={t("notifyTitle")}
          description={t("notifyDescription")}
          closeLabel={common("close")}
        >
          <NotifyForm purpose="plans" source="subscribe" />
        </Dialog>
      ) : null}
    </div>
  );
}
