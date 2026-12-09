import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { lumora, photo } from "../content/lumora";
import { UZ_REGIONS, UZ_VIEWBOX } from "../content/uzMap";
import { fmtDate, locale, t, useLang } from "../i18n";
import { Stable } from "../i18n/Stable";
import { useStill } from "../lib/motion";

/* Where Lumora runs: a map of Uzbekistan's 14 regions (borders: geoBoundaries / OpenStreetMap,
   ODbL, see src/content/uzMap.ts). Regions with rounds carry a mark. Next to the map a photo reel
   rolls to the photos of the region under the pointer, and the panel under it lists its rounds.
   Rounds and photos come from src/content/lumora.ts. */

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
  Termez: "surkhandarya",
  Surkhandarya: "surkhandarya",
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
  // moves also with reduced motion (owner's request, see src/lib/motion.ts)
  const reduce = useStill();
  const [active, setActive] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // photos load once the map comes near the screen, so the reel never waits on a download
  const near = useInView(box, { once: true, margin: "400px 0px" });
  const visible = useInView(box);

  const { byRegion, reel } = useMemo(() => {
    const m: Record<string, { rounds: Round[] }> = {};
    for (const r of UZ_REGIONS) m[r.key] = { rounds: [] };
    for (const round of lumora.rounds) {
      for (const city of round.city.split(",").map((c) => c.trim())) {
        const key = CITY_REGION[city];
        if (key && !m[key].rounds.includes(round)) m[key].rounds.push(round);
      }
    }
    // one strip of photos, grouped by region
    const list: { name: string; region: string }[] = [];
    for (const r of UZ_REGIONS) {
      for (const name of Object.keys(lumora.photos)) {
        if (PHOTO_REGION.find(([prefix]) => name.startsWith(prefix))?.[1] === r.key) list.push({ name, region: r.key });
      }
    }
    return { byRegion: m, reel: list };
  }, []);

  const withRounds = UZ_REGIONS.filter((r) => byRegion[r.key].rounds.length > 0);
  const total = lumora.rounds.length;
  const info = active ? byRegion[active] : null;
  const n = (v: number) => v.toLocaleString(locale());

  // which frame of the reel shows: the active region's photos, or all of them in turn
  const [frame, setFrame] = useState(0);
  const own = active ? reel.map((p, i) => (p.region === active ? i : -1)).filter((i) => i >= 0) : [];
  const pool = active ? own : reel.map((_, i) => i);
  const ownKey = own.join(",");

  useEffect(() => {
    if (active && own.length) setFrame(own[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ownKey]);

  useEffect(() => {
    if (reduce || !visible || pool.length < 2) return;
    const id = window.setInterval(() => {
      setFrame((f) => {
        const at = pool.indexOf(f);
        return pool[(at + 1) % pool.length];
      });
    }, 3200);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, visible, active, ownKey]);

  const shown = reel[frame];
  const noPhotos = !!active && own.length === 0;

  return (
    <div ref={box} className="rounded-xl border border-line bg-surface p-5 md:col-span-full md:p-8">
      <h3 className="text-[20px]">
        <Stable k="home.about.citiesTitle" />
      </h3>
      <p className="mt-1 text-[14px] text-mist">
        <Stable k="home.map.lead" vars={{ regions: withRounds.length, rounds: total }} />
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        {/* the map */}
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
                onClick={() => setActive(r.key)}
                className="cursor-pointer outline-none transition-[fill,fill-opacity] duration-200"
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
              <circle
                cx={r.cx}
                cy={r.cy}
                r={active === r.key ? 9 : 7}
                fill={active === r.key ? "var(--color-on-accent)" : "var(--color-accent)"}
                stroke={active === r.key ? "var(--color-accent)" : "var(--color-on-accent)"}
                strokeWidth={2.5}
              />
            </g>
          ))}
        </svg>

        <div className="grid gap-4">
          {/* the photo reel: one tall strip that rolls up or down to the frame */}
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-cloud">
            {near && (
              <motion.div
                className="flex h-full flex-col"
                initial={false}
                animate={{ y: `-${frame * 100}%` }}
                transition={reduce ? { duration: 0 } : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              >
                {reel.map((p) => (
                  <img
                    key={p.name}
                    src={photo(p.name, 800)}
                    alt={lumora.photos[p.name]}
                    width={800}
                    height={600}
                    decoding="async"
                    className="h-full w-full shrink-0 object-cover"
                  />
                ))}
              </motion.div>
            )}
            {/* a region with no photos yet: the reel dims and says so */}
            <div className={`absolute inset-0 grid place-items-center bg-ink/55 p-6 text-center text-[15px] font-medium text-white transition-opacity duration-300 ${noPhotos ? "opacity-100" : "pointer-events-none opacity-0"}`}>
              <Stable k="home.map.noPhotos" />
            </div>
            {shown && !noPhotos && (
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-ink/70 px-2.5 py-1 text-[13px] font-medium text-white">
                <MapPin size={13} aria-hidden /> {t(`home.region.${shown.region}`)}
              </span>
            )}
          </div>

          {/* what happened there */}
          <div className="min-h-[150px] rounded-lg border border-line p-5" aria-live="polite">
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
                        className="min-h-11 rounded-md border border-line px-2.5 text-[13px] transition-colors hover:border-sky hover:text-sky"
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
                  <ul className="mt-2 grid">
                    {info.rounds.slice(0, 4).map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-line py-2 text-[14px] first:border-t-0">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <CalendarDays size={14} aria-hidden className="text-sky" /> {fmtDate(`${r.date}T12:00`, { day: "numeric", month: "short", year: "numeric" })}
                        </span>
                        {r.participants > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-mist">
                            <Users size={14} aria-hidden /> {n(r.participants)}
                          </span>
                        )}
                        {r.venue && <span className="text-mist">{r.venue}</span>}
                      </li>
                    ))}
                    {info.rounds.length > 4 && (
                      <li className="pt-1 text-[13px] text-mist">
                        <Stable k="home.map.more" vars={{ n: info.rounds.length - 4 }} />
                      </li>
                    )}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
