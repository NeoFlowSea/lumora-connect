import type { Mosaic as M } from "./engine";
export type Mosaic = M;

/** what the page tells the tiles; kept apart from the engine, which loads later */
export const mosaic = {
  /** the dial: minutes since 11:00 */
  minutes: 0,
  /** the map: rounds in each region, in the order of UZ_REGIONS, and the one being pointed at */
  rounds: [] as number[],
  region: -1,
  /** photos on the backs of the wall */
  photos: [] as string[],
};
