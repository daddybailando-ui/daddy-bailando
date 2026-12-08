"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";

/** A page counts as long when it is taller than this many screens; short pages show neither control. */
const LONG_PAGE_SCREENS = 2;

/**
 * A thin progress line along the top edge and a Back to top button, both only on long pages.
 * The line moves with `transform: scaleX` and the button fades with opacity and transform, so
 * nothing changes the layout. The scroll handler is passive and runs at most once per frame.
 */
export function BackToTop() {
  const t = useTranslations("common");
  const bar = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  const [away, setAway] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${progress})`;
      setLong(document.documentElement.scrollHeight > window.innerHeight * LONG_PAGE_SCREENS);
      setAway(window.scrollY > window.innerHeight);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Pages change height as content loads and as routes change.
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const shown = long && away;

  return (
    <>
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-x-0 top-0 z-[55] h-[3px] transition-opacity duration-300",
          long ? "opacity-100" : "opacity-0",
        )}
      >
        <div ref={bar} className="logo-gradient h-full origin-left" style={{ transform: "scaleX(0)" }} />
      </div>
      <Tooltip
        label={t("backToTop")}
        className={cn(
          "back-to-top glass fixed right-4 z-[50] rounded-pill border border-line",
          "transition-[opacity,translate] duration-200 ease-out",
          shown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
        )}
      >
        <button
          type="button"
          aria-label={t("backToTop")}
          aria-hidden={!shown || undefined}
          tabIndex={shown ? 0 : -1}
          onClick={() => {
            const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
            document.getElementById("main")?.focus({ preventScroll: true });
          }}
          className="flex size-12 items-center justify-center rounded-pill text-ink transition-[translate,scale,color] duration-200 ease-out hover:-translate-y-0.5 hover:text-accent-hover active:translate-y-0 active:scale-95"
        >
          <ArrowUp className="size-5" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </Tooltip>
    </>
  );
}
