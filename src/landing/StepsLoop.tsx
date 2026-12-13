import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationFrame, useInView, useMotionValue } from "framer-motion";
import { Check, Trophy } from "lucide-react";
import { t, useLang } from "../i18n";
import { lumora } from "../content/lumora";
import { Stable } from "../i18n/Stable";
import { useStill } from "../lib/motion";

/* The four stages of a round as a loop: the list on the left, a small scene on the right that
   plays what happens at that stage (team form, the case arriving, a prototype being built, the
   jury scoring). Each stage runs STEP_MS, the bar under it fills, then the next one starts.
   Hover or keyboard focus pauses it; a click picks a stage. It moves also with reduced motion
   (owner's request, see src/lib/motion.ts); the bar runs on requestAnimationFrame for that reason. */

const STEP_MS = 4200;
type Stage = (typeof lumora.stages)[number];

export function StepsLoop() {
  useLang();
  const reduce = useStill();
  const [step, setStep] = useState(0);
  const [hold, setHold] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { amount: 0.4 });
  const paused = hold || !seen;
  const stage = lumora.stages[step];
  const progress = useMotionValue(0);
  const next = () => {
    progress.set(0);
    setStep((x) => (x + 1) % lumora.stages.length);
  };
  const pick = (i: number) => {
    progress.set(0);
    setStep(i);
  };

  // the bar under the playing stage fills over STEP_MS; when it is full the next stage starts
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useAnimationFrame((_, delta) => {
    if (reduce || pausedRef.current) return;
    const p = progress.get() + delta / STEP_MS;
    if (p >= 1) next();
    else progress.set(p);
  });

  // when the blocks are set to stand still, the stages still change in turn, without movement
  useEffect(() => {
    if (!reduce || paused) return;
    const id = window.setTimeout(next, STEP_MS);
    return () => window.clearTimeout(id);
  }, [reduce, paused, step]);

  return (
    <div
      ref={box}
      // only a real mouse pauses it: on a phone a tap would otherwise stop the loop for good
      onPointerEnter={(e) => e.pointerType === "mouse" && setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setHold(true)}
      onBlur={() => setHold(false)}
      className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.3fr)]"
    >
      <ol className="grid gap-2">
        {lumora.stages.map((s, i) => {
          const on = i === step;
          return (
            <li key={s}>
              <button
                type="button"
                onClick={() => pick(i)}
                aria-current={on ? "step" : undefined}
                className={`relative w-full overflow-hidden rounded-xl border p-4 text-left transition-colors md:p-5 ${on ? "border-sky bg-surface" : "border-line hover:border-sky/50"}`}
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[14px] font-semibold transition-colors ${on ? "bg-accent text-on-accent" : "border border-sky/40 text-sky"}`}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-sky">
                      {t(`home.format.${s}.label`)} · {t(`home.format.when.${s}`)}
                    </span>
                    <span className="block text-[17px] font-semibold tracking-[-0.01em]">
                      <Stable k={`home.format.${s}`} />
                    </span>
                  </span>
                </div>
                {/* the bar fills while this stage plays */}
                {on && !reduce && <motion.span aria-hidden className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-accent" style={{ scaleX: progress }} />}
              </button>
            </li>
          );
        })}
      </ol>

      {/* the scene */}
      <div className="relative min-h-[300px] overflow-hidden rounded-xl bg-cloud p-5 md:p-7" aria-live="polite">
        <span className="inline-flex items-center rounded-md bg-surface px-2.5 py-1 text-[13px] font-medium text-sky">
          {step + 1}/4 · {t(`home.format.when.${stage}`)}
        </span>
        <AnimatePresence mode="wait">
          <motion.div
            key={stage}
            className="mt-5"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -12, transition: { duration: 0.2 } }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <Scene stage={stage} still={!!reduce} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** shows its children after `delay` seconds; with `still` they are there from the start */
function In({ delay, still, children, className, x = 0, y = 8 }: { delay: number; still: boolean; children: React.ReactNode; className?: string; x?: number; y?: number }) {
  return (
    <motion.div
      className={className}
      initial={still ? false : { opacity: 0, x, y }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ delay, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** a bar that grows to `to` (0..1) after `delay` */
function Grow({ to, delay, still, className }: { to: number; delay: number; still: boolean; className: string }) {
  return (
    <motion.div
      className={`h-full origin-left rounded-full ${className}`}
      style={{ width: `${to * 100}%` }}
      initial={still ? false : { scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ delay, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
    />
  );
}

function Scene({ stage, still }: { stage: Stage; still: boolean }) {
  if (stage === "register") {
    // the team form: three members join, then the team is in
    return (
      <div className="max-w-[420px] rounded-lg bg-surface p-5">
        <div className="text-[13px] text-mist">
          <Stable k="home.format.scene.team" />
        </div>
        <div className="mt-1 font-mono text-[16px]">my_team</div>
        <div className="mt-4 grid gap-2.5">
          {["A", "D", "S"].map((l, i) => (
            <In key={l} delay={0.3 + i * 0.45} still={still} x={-16} y={0} className="flex items-center gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tint-2 text-[13px] font-semibold text-sky">{l}</span>
              <span className="h-2.5 rounded-full bg-tint-2" style={{ width: `${[46, 58, 38][i]}%` }} />
            </In>
          ))}
        </div>
        <In delay={1.8} still={still} className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-go px-2.5 py-1 text-[13px] font-semibold text-white">
          <Check size={14} aria-hidden /> <Stable k="home.format.scene.registered" />
        </In>
      </div>
    );
  }

  if (stage === "case") {
    // the case arrives from the partner company; a real case from the Bukhara round
    return (
      <In delay={0.15} still={still} x={40} y={0} className="max-w-[460px] rounded-lg bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-tint-2 px-2 py-0.5 text-[13px] font-semibold text-sky">
            <Stable k="home.format.scene.caseTag" />
          </span>
          <span className="text-[13px] text-mist">
            <Stable k="home.format.scene.caseFrom" />
          </span>
        </div>
        <p className="mt-3 text-[18px] font-semibold leading-snug">
          <Stable k="home.format.scene.caseText" />
        </p>
        <div className="mt-4 h-[3px] w-40 overflow-hidden rounded-full bg-tint">
          <Grow to={1} delay={0.9} still={still} className="bg-accent" />
        </div>
      </In>
    );
  }

  if (stage === "prototype") {
    // code on the left, the app screen putting itself together on the right
    const code = [0.7, 0.45, 0.85, 0.55, 0.62, 0.35];
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-5">
        <div className="grid gap-2.5 rounded-lg bg-surface p-4 font-mono">
          {code.map((w, i) => (
            <div key={i} className="flex h-2.5 items-center gap-2">
              <span className="w-4 shrink-0 text-right text-[11px] leading-none text-mist">{i + 1}</span>
              <div className="h-full flex-1">
                <Grow to={w} delay={0.2 + i * 0.28} still={still} className={i % 3 === 0 ? "bg-sky/70" : "bg-tint-2"} />
              </div>
            </div>
          ))}
        </div>
        <div className="w-[118px] rounded-[18px] border-[3px] border-ink/80 bg-surface p-2">
          <div className="mx-auto mb-2 h-1 w-8 rounded-full bg-ink/20" />
          {[
            "h-7 bg-accent",
            "h-10 bg-tint-2",
            "h-10 bg-tint-2",
            "h-10 bg-tint-2",
            "h-6 bg-go",
          ].map((c, i) => (
            <In key={i} delay={0.6 + i * 0.35} still={still} y={10} className={`mb-1.5 rounded-md ${c}`}>
              <span />
            </In>
          ))}
        </div>
      </div>
    );
  }

  // pitch: the jury's five criteria, each scored, then the podium
  const scores = [0.9, 0.75, 0.8, 0.85, 0.7];
  return (
    <div className="grid gap-3 rounded-lg bg-surface p-5">
      {lumora.judging.map((j, i) => (
        <div key={j.key} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 sm:grid-cols-[minmax(0,12rem)_1fr]">
          <span className="truncate text-[13px] text-mist" title={t(`home.format.scene.q.${j.key}`)}>
            <Stable k={`home.format.scene.q.${j.key}`} />
          </span>
          <div className="h-2.5 rounded-full bg-tint">
            <Grow to={scores[i]} delay={0.25 + i * 0.3} still={still} className="bg-accent" />
          </div>
        </div>
      ))}
      <In delay={1.7} still={still} className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-md bg-tint-2 px-2.5 py-1 text-[13px] font-semibold text-sky">
        <Trophy size={14} aria-hidden /> <Stable k="home.format.scene.top3" />
      </In>
    </div>
  );
}
