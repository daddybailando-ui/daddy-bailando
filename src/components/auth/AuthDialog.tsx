"use client";

import { useRef, useState, type RefObject } from "react";
import { AnimatePresence, m } from "motion/react";
import { Dialog as RadixDialog } from "radix-ui";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { SignInForm } from "@/components/account/SignInForm";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";
import { backdropVariants, dialogVariants, sheetVariants } from "@/lib/motion";
import type { PendingAction } from "@/lib/auth/pending";

const PHONE_QUERY = "(max-width: 767px)";

/**
 * "Sign in to continue": opens when a signed-out visitor presses Add to playlist, Buy or Play full
 * song, so they never leave the page. Centred
 * on larger screens, a bottom sheet on phones. Radix gives the focus trap, Escape, `aria-modal`
 * labelling and the return of focus; the motion comes from `lib/motion.ts` and follows reduced motion.
 */
export function AuthDialog({
  open,
  action,
  onOpenChange,
  onClosed,
  onAbandon,
  returnFocusTo,
}: {
  open: boolean;
  action: PendingAction;
  onOpenChange: (open: boolean) => void;
  /** Called after the closing animation, so the dialog can be removed. */
  onClosed: () => void;
  /** Called when the visitor closes the dialog without starting to sign in. */
  onAbandon: () => void;
  returnFocusTo: RefObject<HTMLElement | null>;
}) {
  const t = useTranslations("auth");
  const started = useRef(false);
  // This component only exists in the browser (it loads after a click), so the screen can be asked at once.
  const [phone] = useState(() => window.matchMedia(PHONE_QUERY).matches);
  const next = `${window.location.pathname}${window.location.search}`;
  const intro =
    action.type === "buy-many"
      ? t("intro.buy-many", { count: action.items.length })
      : action.type === "buy-album"
        ? t("intro.buy-album", { album: action.albumTitle })
      : t(`intro.${action.type}`, { song: action.song.title });

  function change(value: boolean) {
    if (!value && !started.current) onAbandon();
    onOpenChange(value);
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={change}>
      <AnimatePresence onExitComplete={onClosed}>
        {open ? (
          <RadixDialog.Portal forceMount>
            <RadixDialog.Overlay asChild forceMount>
              <m.div
                variants={backdropVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="fixed inset-0 z-[97] bg-black/60 backdrop-blur-sm"
              />
            </RadixDialog.Overlay>
            <RadixDialog.Content
              forceMount
              aria-modal="true"
              data-testid="auth-dialog"
              onCloseAutoFocus={(event) => {
                const trigger = returnFocusTo.current;
                if (trigger?.isConnected) {
                  event.preventDefault();
                  trigger.focus();
                }
              }}
              onPointerDown={(event) => {
                // The wrapper fills the screen; a press on the empty part closes the dialog.
                if (event.target === event.currentTarget) change(false);
              }}
              className={cn(
                "fixed inset-0 z-[98] flex justify-center outline-none",
                phone ? "items-end" : "items-center p-4",
              )}
            >
              <m.div
                variants={phone ? sheetVariants : dialogVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className={cn(
                  "relative w-full overflow-y-auto border border-line bg-surface p-6 text-ink panel-glow",
                  phone
                    ? "max-h-[92dvh] rounded-t-sheet border-b-0 pb-[calc(24px+var(--safe-bottom))]"
                    : "max-h-[88dvh] max-w-md rounded-sheet",
                )}
              >
                <RadixDialog.Title className="type-h3 pr-12">{t("title")}</RadixDialog.Title>
                <RadixDialog.Description className="mt-2 text-soft">
                  {intro}
                </RadixDialog.Description>
                <div className="mt-6">
                  <SignInForm
                    next={next}
                    onStart={() => {
                      started.current = true;
                    }}
                  />
                </div>
                <p className="type-small mt-5 text-faint">{t("note")}</p>
                <Tooltip label={t("close")} className="absolute right-3 top-3">
                  <RadixDialog.Close
                    aria-label={t("close")}
                    className={cn(
                      "flex size-12 items-center justify-center rounded-pill",
                      "text-soft transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-surface",
                    )}
                  >
                    <X className="size-6" strokeWidth={1.5} aria-hidden="true" />
                  </RadixDialog.Close>
                </Tooltip>
              </m.div>
            </RadixDialog.Content>
          </RadixDialog.Portal>
        ) : null}
      </AnimatePresence>
    </RadixDialog.Root>
  );
}
