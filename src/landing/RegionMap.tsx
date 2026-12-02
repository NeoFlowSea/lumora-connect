import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { lumora, photo } from "../content/lumora";
import { UZ_REGIONS, UZ_VIEWBOX } from "../content/uzMap";
import { fmtDate, locale, t, useLang } from "../i18n";
import { Stable } from "../i18n/Stable";

/* Where Lumora runs: a map of Uzbekistan's 14 regions. Regions with rounds carry a mark; hover
   (or tap on a phone) highlights a region, its event photos pop up next to it and the panel lists
   its rounds. Rounds and photos come from src/content/lumora.ts; borders from src/content/uzMap.ts. */

/** city of a round -> region key */
const CITY_REGION: Record<string, string> = {
  Tashkent: "tashkent",
  Andijan: "andijan",
  Guliston: "syrdarya",
  Bukhara: "bukhara",
  Nukus: "karakalpakstan",
  Samarkand: "samarkand",
  Fergana: "fergana",
  Karshi: "kashkadarya",
  Namangan: "namangan",
  Jizzakh: "jizzakh",
};

/** photo name prefix -> region key (photos from rounds in those cities) */
const PHOTO_REGION: [string, string][] = [
  ["school21-", "tashkent"],
  ["tashkent-", "tashkent"],
  ["teamwork-", "tashkent"],
  ["bukhara-", "bukhara"],
  ["andijan-", "andijan"],
  ["fergana-", "fergana"],
];

type Round = (typeof lumora.rounds)[number];

export function RegionMap() {
  useLang();
  const reduce = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);

  const byRegion = useMemo(() => {
    const m: Record<string, { rounds: Round[]; photos: string[] }> = {};
    for (const r of UZ_REGIONS) m[r.key] = { rounds: [], photos: [] };
    for (const round of lumora.rounds) {
      for (const city of round.city.split(",").map((c) => c.trim())) {
        const key = CITY_REGION[city];
        if (key && !m[key].rounds.includes(round)) m[key].rounds.push(round);
      }
    }
    for (const name of Object.keys(lumora.photos)) {
      const hit = PHOTO_REGION.find(([prefix]) => name.startsWith(prefix));
      if (hit) m[hit[1]].photos.push(name);
    }
    return m;
  }, []);

  const withRounds = UZ_REGIONS.filter((r) => byRegion[r.key].rounds.length > 0);
  const total = lumora.rounds.length;
  const shape = UZ_REGIONS.find((r) => r.key === active) ?? null;
  const info = active ? byRegion[active] : null;
  const [vbW, vbH] = UZ_VIEWBOX.split(" ").slice(2).map(Number);
  const n = (v: number) => v.toLocaleString(locale());

  return (
    <div className="spot rounded-xl border border-line bg-surface p-5 md:col-span-full md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-[20px]">
            <Stable k="home.about.citiesTitle" />
          </h3>
          <p className="mt-1 text-[14px] text-mist">
            <Stable k="home.map.lead" vars={{ regions: withRounds.length, rounds: total }} />
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        {/* the map */}
        <div className="relative" onMouseLeave={() => setActive(null)}>
          <svg viewBox={UZ_VIEWBOX} className="h-auto w-full" role="group" aria-label={t("home.about.citiesTitle")}>
            {UZ_REGIONS.map((r) => {
              const has = byRegion[r.key].rounds.length > 0;
              const on = active === r.key;
              return (
                <path
                  key={r.key}
                  d={r.d}
                  tabIndex={0}
                  role="button"
                  aria-pressed={on}
                  aria-label={t(`home.region.${r.key}`)}
                  onMouseEnter={() => setActive(r.key)}
                  onFocus={() => setActive(r.key)}
                  onClick={() => setActive(on ? null : r.key)}
                  className="cursor-pointer outline-none transition-[fill] duration-200"
                  style={{
                    fill: on ? "var(--color-accent)" : has ? "var(--color-blue)" : "var(--color-tint-2)",
                    fillOpacity: on ? 1 : has ? 0.5 : 1,
                    stroke: "var(--color-surface)",
                    strokeWidth: r.key === "tashkent" ? 1 : 1.6,
                    strokeLinejoin: "round",
                  }}
                />
              );
            })}
            {/* marks where rounds took place */}
            {withRounds.map((r) => (
              <g key={r.key} pointerEvents="none">
                {!reduce && (
                  <circle cx={r.cx} cy={r.cy} r={9} fill="var(--color-accent)" opacity={0.35}>
                    <animate attributeName="r" values="7;18;7" dur="2.6s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.45;0;0.45" dur="2.6s" repeatCount="indefinite" />
                  </circle>
                )}
                <circle cx={r.cx} cy={r.cy} r={active === r.key ? 9 : 7} fill={active === r.key ? "var(--color-on-accent)" : "var(--color-accent)"} stroke={active === r.key ? "var(--color-accent)" : "var(--color-on-accent)"} strokeWidth={2.5} />
              </g>
            ))}
          </svg>

          {/* event photos pop up next to the region */}
          <AnimatePresence>
            {shape && info && info.photos.length > 0 && (
              <motion.div
                key={shape.key}
                className="pointer-events-none absolute z-10 hidden w-[44%] max-w-[260px] sm:block"
                // beside the mark, never on top of it: to the left of eastern regions, to the right of the rest
                style={{
                  left: `${shape.cx / vbW > 0.55 ? Math.max((shape.cx / vbW) * 100 - 48, 0) : (shape.cx / vbW) * 100 + 5}%`,
                  top: `${Math.min(Math.max((shape.cy / vbH) * 100 - 32, -4), 40)}%`,
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
              >
                {info.photos.slice(0, 3).map((p, i) => (
                  <motion.img
                    key={p}
                    src={photo(p, 800)}
                    alt=""
                    className="absolute inset-x-0 top-0 aspect-[4/3] w-full rounded-lg border-2 border-surface object-cover shadow-lg"
                    initial={reduce ? false : { y: 24, opacity: 0, rotate: 0, scale: 0.9 }}
                    animate={{ y: i * 10, opacity: 1, rotate: (i - 1) * 5, scale: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 22, delay: i * 0.06 }}
                    style={{ zIndex: 3 - i }}
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <p className="mt-2 text-[12px] text-mist">
            <Stable k="home.map.credit" />
          </p>
        </div>

        {/* what happened there */}
        <div className="min-h-[180px] rounded-lg border border-line bg-paper/60 p-5" aria-live="polite">
          {!active || !info ? (
            <div>
              <p className="text-[15px] font-semibold">
                <Stable k="home.map.hintTitle" />
              </p>
              <p className="mt-1 text-[14px] text-mist">
                <Stable k="home.map.hint" />
              </p>
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {withRounds.map((r) => (
                  <li key={r.key}>
                    <button
                      type="button"
                      onClick={() => setActive(r.key)}
                      className="min-h-9 rounded-md border border-line px-2.5 text-[13px] transition-colors hover:border-sky hover:text-sky"
                    >
                      <Stable k={`home.region.${r.key}`} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div>
              <p className="flex items-center gap-2 text-[18px] font-semibold">
                <MapPin size={18} aria-hidden className="text-accent" /> {t(`home.region.${active}`)}
              </p>
              {info.rounds.length === 0 ? (
                <p className="mt-2 text-[14px] text-mist">
                  <Stable k="home.map.soon" />
                </p>
              ) : (
                <ul className="mt-3 grid gap-3">
                  {info.rounds.slice(0, 4).map((r) => (
                    <li key={r.id} className="border-t border-line pt-3 text-[14px]">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <CalendarDays size={14} aria-hidden className="text-sky" /> {fmtDate(`${r.date}T12:00`, { day: "numeric", month: "short", year: "numeric" })}
                        </span>
                        {r.participants > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-mist">
                            <Users size={14} aria-hidden /> {n(r.participants)}
                          </span>
                        )}
                      </div>
                      {r.venue && <div className="mt-0.5 text-mist">{r.venue}</div>}                    </li>
                  ))}
                  {info.rounds.length > 4 && (
                    <li className="text-[13px] text-mist">
                      <Stable k="home.map.more" vars={{ n: info.rounds.length - 4 }} />
                    </li>
                  )}
                </ul>
              )}
              {/* on phones the photos sit here, under the text */}
              {info.photos.length > 0 && (
                <div className="mt-4 grid grid-cols-3 gap-2 sm:hidden">
                  {info.photos.slice(0, 3).map((p) => (
                    <img key={p} src={photo(p, 800)} alt="" loading="lazy" className="aspect-square w-full rounded-md object-cover" />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
