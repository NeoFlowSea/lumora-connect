import { useRef } from "react";
import { animate, motion, useAnimationFrame, useInView, useMotionValue } from "framer-motion";
import { useLang } from "../i18n";
import { lumora } from "../content/lumora";
import { Stable } from "../i18n/Stable";
import { Shield } from "../components/Logo";

/* Prizes of the next round on a podium: 2nd, 1st, 3rd from left to right. Each device is a small
   CSS 3D object (front with the Lumora shield on the screen, back with the camera, and a stack of
   thin layers for the thickness) that turns slowly on its own axis. When the block comes into
   view the devices drop onto their places, 3rd first and 1st last. Hover turns a device to face
   you and holds it. They move even when the system asks for reduced motion: the owner wants
   the prizes to turn for everyone (overrides the reduced-motion rule in CLAUDE.md).
   Models come from lumora.nextRound.prizes (stand-ins for now; the note under the podium says so). */

type Kind = "tablet" | "phone" | "watch";

/** owner, 3 Dec 2026: the prizes turn and drop even with reduced motion on. false brings the rule back. */
const MOTION_ALWAYS = true;

/** size of each device in px: body width and height, corner radius, thickness */
const DIMS: Record<Kind, { w: number; h: number; r: number; depth: number }> = {
  tablet: { w: 76, h: 100, r: 10, depth: 7 },
  phone: { w: 44, h: 90, r: 10, depth: 7 },
  watch: { w: 54, h: 54, r: 27, depth: 11 },
};
/** start angle and degrees per second, so the three never turn in step */
const SPIN: Record<Kind, { start: number; speed: number }> = {
  tablet: { start: 0, speed: 40 },
  phone: { start: 140, speed: 46 },
  watch: { start: 250, speed: 52 },
};
/* device colours: a silver body that reads on both the light and the dark card, black glass */
const BODY = "#c9d1de";
const EDGE = "#a9b3c3";
const BACK = "#dde3ec";
const GLASS = "#141922";
const STRAP = "#3a4252";

function Device3D({ kind }: { kind: Kind }) {
  const reduce = MOTION_ALWAYS ? false : matchMedia("(prefers-reduced-motion: reduce)").matches;
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box);
  const hold = useRef(false);
  const angle = useMotionValue(reduce ? 0 : SPIN[kind].start);
  const { w, h, r, depth } = DIMS[kind];
  const watch = kind === "watch";

  useAnimationFrame((_, delta) => {
    if (reduce || !seen || hold.current) return;
    angle.set(angle.get() + (delta / 1000) * SPIN[kind].speed);
  });

  const face = () => {
    if (reduce) return;
    hold.current = true;
    const a = angle.get();
    animate(angle, Math.round(a / 360) * 360, { type: "spring", stiffness: 120, damping: 18 });
  };

  // the shape of one slice: the body, and for the watch the straps above and below it
  const slice = (z: number, key: string | number) => (
    <div key={key} className="absolute inset-0" style={{ transform: `translateZ(${z}px)` }}>
      {watch && (
        <div className="absolute left-1/2 -translate-x-1/2 rounded-md" style={{ top: -18, width: 26, height: h + 36, background: STRAP }} />
      )}
      <div className="absolute inset-0" style={{ borderRadius: r, background: EDGE }} />
    </div>
  );

  const layers = [];
  for (let z = -depth / 2 + 1; z < depth / 2; z += 1) layers.push(slice(z, z));

  return (
    <div
      ref={box}
      className="grid h-[118px] place-items-end justify-center"
      style={{ perspective: 600 }}
      onMouseEnter={face}
      onMouseLeave={() => (hold.current = false)}
    >
      <motion.div className="relative" style={{ width: w, height: h, rotateY: angle, transformStyle: "preserve-3d", marginBottom: watch ? 18 : 0 }}>
        {layers}
        {/* front: the screen with the Lumora shield */}
        <div
          className="absolute inset-0 grid place-items-center"
          style={{ transform: `translateZ(${depth / 2}px)`, backfaceVisibility: "hidden", borderRadius: r, background: BODY, padding: 2 }}
        >
          <div className="grid h-full w-full place-items-center" style={{ borderRadius: r - 2, background: GLASS, padding: watch ? 4 : 3 }}>
            <div className="grid h-full w-full place-items-center bg-blue" style={{ borderRadius: watch ? "50%" : r - 5 }}>
              <Shield size={kind === "tablet" ? 28 : 18} />
            </div>
          </div>
        </div>
        {/* back: body colour, the camera in the corner */}
        <div
          className="absolute inset-0"
          style={{ transform: `rotateY(180deg) translateZ(${depth / 2}px)`, backfaceVisibility: "hidden", borderRadius: r, background: BACK }}
        >
          {!watch && (
            <div className="absolute left-2 top-2 grid gap-1">
              <span className="block h-2.5 w-2.5 rounded-full" style={{ background: GLASS }} />
              <span className="block h-2.5 w-2.5 rounded-full" style={{ background: GLASS }} />
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

const HEIGHT: Record<number, string> = { 1: "h-20", 2: "h-14", 3: "h-10" };
/** the drop: 3rd lands first, 1st last */
const DROP_DELAY: Record<number, number> = { 3: 0, 2: 0.3, 1: 0.6 };

export function Prizes() {
  useLang();
  const reduce = MOTION_ALWAYS ? false : matchMedia("(prefers-reduced-motion: reduce)").matches;
  // 1st, 2nd, 3rd in reading order; CSS order puts 1st in the middle
  const prizes = [...lumora.nextRound.prizes].sort((a, b) => a.place - b.place);
  return (
    <div className="mt-8">
      <h4 className="text-[15px] font-semibold">
        <Stable k="landing.next.prizesTitle" />
      </h4>
      <ol className="mt-4 grid grid-cols-3 items-end gap-2 sm:gap-3">
        {prizes.map((p) => (
          <li key={p.place} className={`flex min-w-0 flex-col items-center text-center ${p.place === 1 ? "order-2" : p.place === 2 ? "order-1" : "order-3"}`}>
            <motion.div
              className="w-full"
              initial={reduce ? false : { y: -90, opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ delay: DROP_DELAY[p.place], type: "spring", stiffness: 380, damping: 15, opacity: { duration: 0.2, delay: DROP_DELAY[p.place] } }}
            >
              <Device3D kind={p.kind} />
            </motion.div>
            <div className="mt-2 min-h-[2.6em] text-[13px] font-semibold leading-tight sm:text-[14px]">{p.model}</div>
            <div className="text-[12px] text-mist">
              <Stable k={`landing.next.kind.${p.kind}`} />
            </div>
            <div
              className={`mt-2 grid w-full place-items-center rounded-t-lg text-[14px] font-bold ${HEIGHT[p.place]} ${p.place === 1 ? "bg-accent text-on-accent" : "bg-tint-2 text-sky"}`}
            >
              <Stable k={`landing.next.place${p.place}`} />
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[12px] text-mist">
        <Stable k="landing.next.prizesNote" />
      </p>
    </div>
  );
}
