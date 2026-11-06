"use client";

import type { ReactNode } from "react";
import { m } from "motion/react";
import { EAGER_CARDS, revealVariants, staggerDelay } from "@/lib/motion";

/**
 * Fades and lifts its content in once, when it scrolls into view. `index` staggers neighbours; items
 * that are already on screen at load (`index < EAGER_CARDS`) are drawn at once, so the first paint
 * never waits for JavaScript. Without `index` the block always animates when it enters.
 */
export function Reveal({
  index,
  className,
  children,
}: {
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  const eager = index !== undefined && index < EAGER_CARDS;
  return (
    <m.div
      className={className}
      variants={revealVariants}
      custom={index === undefined ? 0 : staggerDelay(index)}
      initial={eager ? false : "hidden"}
      whileInView="visible"
      viewport={{ once: true, margin: "0px 0px -48px 0px" }}
    >
      {children}
    </m.div>
  );
}
