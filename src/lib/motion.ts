import { useReducedMotion } from "framer-motion";

/* The owner (3 Dec 2026) wants the prizes, the steps loop and the region map to move for
   everyone, also when the system asks for reduced motion. This overrides the reduced-motion
   rule in CLAUDE.md for those three blocks only. Set MOTION_ALWAYS to false to bring the rule back.
   Their movement runs on framer-motion and requestAnimationFrame, not on CSS animations or
   transitions, because index.css cuts those to 0.01ms under reduced motion. */
export const MOTION_ALWAYS = true;

/** true when these blocks should stand still */
export function useStill(): boolean {
  const reduce = useReducedMotion();
  return MOTION_ALWAYS ? false : !!reduce;
}
