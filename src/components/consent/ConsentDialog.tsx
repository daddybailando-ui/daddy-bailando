"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Overlay";
import type { ConsentChoice } from "@/lib/consent";

/** The cookie settings dialog. Loaded the first time it is opened (NFR-03). */
export default function ConsentDialog({
  optionalServices,
  choice,
  onChoose,
  onClose,
}: {
  optionalServices: boolean;
  choice: ConsentChoice | null;
  onChoose: (choice: ConsentChoice) => void;
  onClose: () => void;
}) {
  const t = useTranslations("consent");
  const common = useTranslations("common");

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title")}
      description={t("dialogIntro")}
      closeLabel={common("close")}
    >
      <div className="flex flex-col gap-5" data-testid="consent-dialog">
        <div>
          <h3 className="type-h3">{t("necessaryTitle")}</h3>
          <p className="text-soft">{t("necessaryText")}</p>
        </div>
        <div>
          <h3 className="type-h3">{t("optionalTitle")}</h3>
          <p className="text-soft">{optionalServices ? t("optionalText") : t("optionalNone")}</p>
          {choice ? (
            <p className="type-small mt-2 text-soft">
              {t(choice === "accepted" ? "currentAccepted" : "currentRejected")}
            </p>
          ) : null}
        </div>
        {optionalServices ? (
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => onChoose("rejected")}>
              {t("reject")}
            </Button>
            <Button variant="primary" onClick={() => onChoose("accepted")}>
              {t("accept")}
            </Button>
          </div>
        ) : (
          <Button variant="primary" onClick={onClose}>
            {common("close")}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
