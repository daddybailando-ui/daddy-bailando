"use client";

import type { ReactNode } from "react";
import { LazyMotion, MotionConfig } from "motion/react";

// The animation engine loads after the page is interactive, so it never delays the first paint.
const loadFeatures = () => import("./features").then((module) => module.default);

/**
 * One provider for the whole site: lazy-loaded features, and `reducedMotion="user"` so that with
 * "reduce motion" switched on, movement and scaling stop and only opacity changes remain.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
