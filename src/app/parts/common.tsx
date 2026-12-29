/* The picture of a person: a photo, or two letters when there is none. */

/* the colours of the tiles */
const TONES = [
  { bg: "#1b3fa8", fg: "#ffffff" },
  { bg: "#12235c", fg: "#ffffff" },
  { bg: "#0b6f76", fg: "#ffffff" },
  { bg: "#f5b335", fg: "#12235c" },
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** two letters: first letters of the first two words, or the first two letters of a single word */
export function monogram(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/**
 * Photo or logo when there is one, otherwise a two-letter monogram.
 * shape "circle" for people, "square" for company logos.
 * tone keeps the old fixed colors for callers that pass it.
 */
export function Avatar({
  name,
  size = 40,
  tone,
  src,
  shape = "circle",
  className = "",
}: {
  name: string;
  size?: number;
  tone?: "blue" | "accent" | "paper";
  src?: string;
  shape?: "circle" | "square";
  className?: string;
}) {
  const radius = shape === "square" ? (size >= 56 ? "rounded-xl" : "rounded-lg") : "rounded-full";
  if (src && /^(data:|https?:|\.?\/)/.test(src)) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        className={`shrink-0 bg-surface object-cover ${radius} ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const fixed = tone ? { blue: "bg-blue text-white", accent: "bg-accent text-on-accent", paper: "bg-paper text-sky ring-1 ring-line" }[tone] : "";
  const auto = tone ? undefined : TONES[hash(name) % TONES.length];
  return (
    <span
      className={`inline-grid shrink-0 select-none place-items-center font-semibold tracking-tight ${radius} ${fixed} ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.36)), background: auto?.bg, color: auto?.fg }}
      aria-hidden
    >
      {monogram(name)}
    </span>
  );
}
