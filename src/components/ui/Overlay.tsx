"use client";

import { useRef, type ReactNode, type TouchEvent } from "react";
import { Dialog as RadixDialog, VisuallyHidden } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Tooltip } from "./Tooltip";

type Side = "center" | "bottom" | "right";

type OverlayProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  closeLabel: string;
  /** Visually hide the title (still read by screen readers). */
  hideTitle?: boolean;
  children: ReactNode;
  className?: string;
  /** Element id, so a trigger can point at it with aria-controls. */
  contentId?: string;
  /** Draws above the full-screen player (used by the playlist picker, which opens from it). */
  raised?: boolean;
  /** Called when focus returns after closing; use to focus a specific trigger. */
  onCloseAutoFocus?: (event: Event) => void;
};

const SWIPE_DISTANCE = 72;

function useSwipeDismiss(axis: "x" | "y", onDismiss: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(event: TouchEvent) {
      const touch = event.touches[0];
      if (touch) start.current = { x: touch.clientX, y: touch.clientY };
    },
    onTouchEnd(event: TouchEvent) {
      const touch = event.changedTouches[0];
      const origin = start.current;
      start.current = null;
      if (!touch || !origin) return;
      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;
      if (axis === "x" && dx > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.5) onDismiss();
      if (axis === "y" && dy > SWIPE_DISTANCE && Math.abs(dy) > Math.abs(dx) * 1.5) onDismiss();
    },
  };
}

function Overlay({
  side,
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  hideTitle,
  children,
  className,
  contentId,
  raised,
  onCloseAutoFocus,
}: OverlayProps & { side: Side }) {
  const swipe = useSwipeDismiss(side === "right" ? "x" : "y", () => onOpenChange(false));
  const swipeProps = side === "center" ? {} : swipe;

  const titleNode = (
    <RadixDialog.Title className={cn("type-h3", side !== "right" && "pr-12")}>
      {title}
    </RadixDialog.Title>
  );

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={cn("fixed inset-0 bg-black/60 anim-fade", raised ? "z-[95]" : "z-[60]")} />
        <RadixDialog.Content
          id={contentId}
          onCloseAutoFocus={onCloseAutoFocus}
          {...swipeProps}
          className={cn(
            "fixed flex flex-col border-line bg-surface text-ink",
            raised ? "z-[96]" : "z-[70]",
            side === "center" &&
              "left-1/2 top-1/2 max-h-[88dvh] w-[calc(100vw-32px)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border p-6 anim-fade",
            side === "bottom" &&
              "inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-sheet border-t p-6 pb-[calc(24px+var(--safe-bottom))] anim-sheet",
            side === "right" &&
              "right-0 top-0 w-full max-w-[420px] overflow-y-auto border-l pt-[var(--safe-top)] anim-menu",
            className,
          )}
          style={
            side === "right" ? { height: "calc(100dvh - var(--player-space))" } : undefined
          }
        >
          {hideTitle ? <VisuallyHidden.Root>{titleNode}</VisuallyHidden.Root> : titleNode}
          {description ? (
            <RadixDialog.Description className="mt-2 text-soft">
              {description}
            </RadixDialog.Description>
          ) : (
            <VisuallyHidden.Root>
              <RadixDialog.Description>{title}</RadixDialog.Description>
            </VisuallyHidden.Root>
          )}
          <div className={cn(side !== "right" && "mt-4", side === "right" && "flex-1")}>
            {children}
          </div>
          <Tooltip label={closeLabel} className="absolute right-3 top-3">
            <RadixDialog.Close
              aria-label={closeLabel}
              className={cn(
                "flex size-12 items-center justify-center rounded-pill",
                "text-soft transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-surface",
              )}
            >
              <X className="size-6" strokeWidth={1.5} aria-hidden="true" />
            </RadixDialog.Close>
          </Tooltip>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** Dialog: centered, 20 px radius (DS-04). */
export function Dialog(props: OverlayProps) {
  return <Overlay side="center" {...props} />;
}

/** Bottom sheet: filters on phones, share, sign-in. Swipe down closes. */
export function BottomSheet(props: OverlayProps) {
  return <Overlay side="bottom" {...props} />;
}

/** Menu panel: opens from the right, up to 420 px wide (FR-MENU-02). Swipe right closes. */
export function MenuPanel(props: OverlayProps) {
  return <Overlay side="right" {...props} />;
}
