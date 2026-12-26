import { useRef, type CSSProperties } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";

/* Flat shapes scattered around the colour bands. The vocabulary is Lumora's own: the shield from the
   logo, the eight-pointed star and the pointed arch of Uzbek tilework, and code brackets.
   Filled shapes carry the colour, line shapes are drawn over them. All decorative (aria-hidden). */

export type ShapeKind = "star" | "arch" | "shield" | "slab" | "dot" | "half" | "tri" | "ring" | "burst" | "wave" | "code" | "square";
type Color = "cobalt" | "orange" | "sun" | "mint" | "white" | "ink";

const COLOR: Record<Color, string> = {
  cobalt: "var(--color-cobalt)",
  orange: "var(--color-flame)",
  sun: "var(--color-sun)",
  mint: "var(--color-mint)",
  white: "#ffffff",
  ink: "var(--color-ink)",
};

/** two squares turned 45 degrees to each other */
const STAR = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 ? 46 * 0.7654 : 46;
  const a = (i * Math.PI) / 8 - Math.PI / 2;
  return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
}).join("L");

const BOX: Partial<Record<ShapeKind, string>> = { slab: "0 0 100 58", half: "0 0 100 52", wave: "0 0 100 60", code: "0 0 100 60" };

const PATH: Record<ShapeKind, string> = {
  star: `M${STAR}Z`,
  arch: "M10 96V48C10 28 30 18 50 4C70 18 90 28 90 48V96Z",
  shield: "M12 12Q12 5 19 5H81Q88 5 88 12V52C88 74 70 84 50 96C30 84 12 74 12 52Z",
  slab: "M8 4H92Q96 4 96 8V50Q96 54 92 54H8Q4 54 4 50V8Q4 4 8 4Z",
  dot: "M50 4A46 46 0 1 1 49.9 4Z",
  half: "M4 48A46 46 0 0 1 96 48Z",
  tri: "M22 14L88 50L22 86Z",
  square: "M14 10H86Q90 10 90 14V86Q90 90 86 90H14Q10 90 10 86V14Q10 10 14 10Z",
  ring: "M50 8A42 42 0 1 1 49.9 8Z",
  burst: "M50 6V94M6 50H94M19 19L81 81M81 19L19 81",
  wave: "M4 46C18 58 34 50 36 34S50 6 64 16S78 40 96 14",
  code: "M30 8L6 30L30 52M70 8L94 30L70 52",
};
const ALWAYS_LINE: ShapeKind[] = ["ring", "burst", "wave", "code"];

export function Shape({ kind, color, line = false, className = "", style }: { kind: ShapeKind; color: Color; line?: boolean; className?: string; style?: CSSProperties }) {
  const stroked = line || ALWAYS_LINE.includes(kind);
  return (
    <svg viewBox={BOX[kind] ?? "0 0 100 100"} aria-hidden className={`block w-full overflow-visible ${className}`} style={style}>
      <path
        d={PATH[kind]}
        fill={stroked ? "none" : COLOR[color]}
        stroke={COLOR[color]}
        // a filled shape gets a thin stroke of its own colour, which rounds its corners
        strokeWidth={stroked ? 2.5 : 6}
        vectorEffect={stroked ? "non-scaling-stroke" : undefined}
        strokeDasharray={kind === "ring" ? "7 7" : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export type Placed = {
  kind: ShapeKind;
  color: Color;
  line?: boolean;
  /** any CSS length; two of left/right and top/bottom */
  at: Pick<CSSProperties, "left" | "right" | "top" | "bottom">;
  w: string;
  rot?: number;
  /** px the shape drifts against the scroll across the whole band; 0 stays put */
  drift?: number;
  /** "md" hides it on phones, where the text needs the room; "phone" shows it only there */
  only?: "md" | "phone";
};

/** shapes behind the content of a band; the band must be position: relative */
export function ShapeField({ items }: { items: Placed[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map((s, i) => (
        <Drifting key={i} s={s} p={scrollYProgress} />
      ))}
    </div>
  );
}

function Drifting({ s, p }: { s: Placed; p: MotionValue<number> }) {
  const y = useTransform(p, (v) => (v - 0.5) * (s.drift ?? 0));
  return (
    <motion.div className={`absolute ${s.only === "md" ? "hidden md:block" : s.only === "phone" ? "md:hidden" : ""}`} style={{ ...s.at, width: s.w, rotate: s.rot ?? 0, y }}>
      <Shape kind={s.kind} color={s.color} line={s.line} />
    </motion.div>
  );
}
