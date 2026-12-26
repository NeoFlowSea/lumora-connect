/* An Uzbek city on the horizon: portals and ribbed domes, a minaret, the Tashkent TV tower, the Chorsu
   dome and plain apartment blocks, with hills behind. Its colours and the light in the windows follow
   the clock (--day-* variables, hour.ts); `night` fixes it at night, for the footer. */

const block = (x: number, w: number, h: number) => `M${x} 260V${260 - h}H${x + w}V260Z`;
/** a portal with a pointed arch cut through it */
const portal = (x: number, w: number, h: number) => {
  const t = 260 - h, m = x + w / 2, a = w * 0.27;
  return `M${x} 260V${t}H${x + w}V260ZM${m - a} 260V${t + h * 0.5}Q${m - a} ${t + h * 0.3} ${m} ${t + h * 0.17}Q${m + a} ${t + h * 0.3} ${m + a} ${t + h * 0.5}V260Z`;
};
const dome = (m: number, base: number, r: number) =>
  `M${m - r * 0.8} 260V${base}H${m - r}C${m - r * 1.12} ${base - r * 0.9} ${m - r * 0.45} ${base - r * 1.35} ${m} ${base - r * 1.75}C${m + r * 0.45} ${base - r * 1.35} ${m + r * 1.12} ${base - r * 0.9} ${m + r} ${base}H${m + r * 0.8}V260Z`;
const minaret = (m: number, h: number) => {
  const t = 260 - h;
  return `M${m - 17} 260L${m - 10} ${t + 26}H${m - 15}V${t + 14}H${m - 10}V${t}Q${m} ${t - 18} ${m + 10} ${t}V${t + 14}H${m + 15}V${t + 26}H${m + 10}L${m + 17} 260Z`;
};
const NEAR = [
  minaret(96, 176), portal(140, 120, 120), dome(300, 152, 36), minaret(352, 128),
  block(392, 56, 84), block(454, 44, 132), block(504, 70, 68),
  // the TV tower
  "M640 260L656 120L650 112V100L657 94L660 6L663 94L670 100V112L664 120L680 260H668L660 168L652 260Z",
  block(712, 60, 96), block(778, 40, 58),
  // Chorsu bazaar: a wide low dome
  "M838 260V206H846Q862 142 928 136V126H936V136Q1002 142 1018 206H1026V260Z",
  block(1048, 50, 118), block(1104, 66, 76), dome(1216, 158, 32), portal(1248, 104, 106), minaret(1386, 160),
].join("");

const lights = (x: number, y: number, cols: number, rows: number) =>
  Array.from({ length: cols * rows }, (_, i) => ({ x: x + (i % cols) * 13, y: y + Math.floor(i / cols) * 17, on: (x + i * 7) % 5 !== 0 }));
const WINDOWS = [
  ...lights(400, 186, 3, 4), ...lights(461, 138, 2, 7), ...lights(512, 202, 4, 3), ...lights(720, 174, 4, 5),
  ...lights(785, 212, 2, 2), ...lights(1055, 152, 3, 6), ...lights(1112, 194, 4, 3),
].filter((w) => w.on);

export function Skyline({ night = false, className = "" }: { night?: boolean; className?: string }) {
  const near = night ? "#100f38" : "var(--day-near)";
  const far = night ? "#26256b" : "var(--day-far)";
  const lamp = night ? "#ffd05c" : "var(--day-lamp)";
  return (
    // the block keeps its height in 3D too: the city stands on its lower edge
    <div data-ground className={className}>
    <svg data-scene={night ? undefined : ""} viewBox="0 0 1440 260" preserveAspectRatio="xMidYMax slice" aria-hidden className="flat-only pointer-events-none block h-full w-full">
      <path fill={far} d="M0 260V178L88 128L150 160L268 82L372 150L470 108L560 166L700 98L806 150L930 88L1042 156L1160 104L1262 160L1360 118L1440 158V260Z" />
      <path fill={near} fillRule="evenodd" d={NEAR} />
      <path fill={near} d="M0 252H1440V261H0Z" />
      <path fill={lamp} d={WINDOWS.map((w) => `M${w.x} ${w.y}h6v8h-6Z`).join("")} />
      {/* light in the arches and at the top of the tower */}
      <path fill={lamp} d="M182 260V222Q200 196 218 222V260ZM1286 260V228Q1300 206 1314 228V260ZM657 100H663V106H657ZM92 104H100V112H92Z" />
    </svg>
    </div>
  );
}
