import { useLang } from "../i18n";
import { lumora } from "../content/lumora";
import { Stable } from "../i18n/Stable";

/* Prizes of the next round as a podium: 2nd, 1st, 3rd from left to right, each with a simple
   drawing of the device. Models come from lumora.nextRound.prizes (stand-ins for now, and the
   note under the podium says so). */

type Kind = "tablet" | "phone" | "watch";

/** line drawings of the devices: screen in the blue, body in the ink colour */
function Device({ kind }: { kind: Kind }) {
  const body = { fill: "var(--color-surface)", stroke: "var(--color-ink)", strokeWidth: 3 };
  const screen = { fill: "var(--color-blue)", fillOpacity: 0.85 };
  if (kind === "tablet")
    return (
      <svg viewBox="0 0 96 124" className="h-[92px] w-auto" aria-hidden>
        <rect x="3" y="3" width="90" height="118" rx="10" {...body} />
        <rect x="10" y="12" width="76" height="100" rx="4" {...screen} />
        <circle cx="48" cy="7.5" r="1.6" fill="var(--color-ink)" />
      </svg>
    );
  if (kind === "phone")
    return (
      <svg viewBox="0 0 52 104" className="h-[78px] w-auto" aria-hidden>
        <rect x="3" y="3" width="46" height="98" rx="9" {...body} />
        <rect x="8" y="8" width="36" height="88" rx="5" {...screen} />
        <circle cx="26" cy="13" r="2" fill="var(--color-ink)" />
      </svg>
    );
  return (
    <svg viewBox="0 0 64 104" className="h-[70px] w-auto" aria-hidden>
      <rect x="19" y="2" width="26" height="26" rx="5" fill="var(--color-ink)" fillOpacity={0.75} />
      <rect x="19" y="76" width="26" height="26" rx="5" fill="var(--color-ink)" fillOpacity={0.75} />
      <circle cx="32" cy="52" r="27" {...body} />
      <circle cx="32" cy="52" r="21" {...screen} />
      <rect x="58" y="46" width="5" height="12" rx="2" fill="var(--color-ink)" />
    </svg>
  );
}

const HEIGHT: Record<number, string> = { 1: "h-20", 2: "h-14", 3: "h-10" };

export function Prizes() {
  useLang();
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
            <Device kind={p.kind} />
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
