import { useReducedMotion } from "framer-motion";

/* The owner (3 Dec 2026) wants the moving parts of the site, now the tiles and the smooth scroll, to move for
   everyone, also when the system asks for reduced motion. Set MOTION_ALWAYS to false to bring that rule back. */
export const MOTION_ALWAYS = true;

/** true when these blocks should stand still */
export function useStill(): boolean {
  const reduce = useReducedMotion();
  return MOTION_ALWAYS ? false : !!reduce;
}
