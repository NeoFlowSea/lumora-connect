import { useState } from "react";
import { t, useLang } from "../i18n";
import { lumora } from "../content/lumora";

/* The Register button written as a line of code: register(team). On hover a thin cursor blinks
   and the city types itself in as an argument; a click shows running… for a moment and
   then opens the form. Screen readers hear the plain "Register". The monospace font is the
   system one (owner's request; the font rule says Onest everywhere). */
export function CodeRegister({ href, wide = false }: { href: string; wide?: boolean }) {
  useLang();
  const [running, setRunning] = useState(false);
  const arg = `, "${lumora.nextRound.city}"`;

  return (
    <a
      href={href}
      aria-label={t("home.hero.register")}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || running) return;
        e.preventDefault();
        setRunning(true);
        window.setTimeout(() => {
          window.location.hash = href.replace(/^#/, "");
          setRunning(false);
        }, 380);
      }}
      // the button already has room for the typed argument, so nothing next to it moves on hover
      className={`group inline-flex min-h-14 items-center whitespace-nowrap rounded-lg bg-go px-6 font-mono text-[17px] text-white transition-colors hover:bg-go-deep ${wide ? "w-full justify-center md:text-[19px]" : "w-[calc(26.5ch+2.5rem)] max-w-full justify-start px-5"}`}
    >
      <span aria-hidden className="inline-flex items-center">
        {running ? (
          <span className="text-white/90">running…</span>
        ) : (
          <>
            <span className="font-bold">register</span>
            <span className="text-white/75">(</span>
            <span>team</span>
            {/* the argument types in on hover: steps() makes it appear letter by letter */}
            <span
              className="inline-block max-w-0 overflow-hidden align-bottom text-[#d9f99d] transition-[max-width] duration-500 ease-[steps(12)] group-hover:max-w-[16ch] group-focus-visible:max-w-[16ch] motion-reduce:transition-none"
            >
              {arg}
            </span>
            <span className="text-white/75">)</span>
          </>
        )}
        {/* the cursor shows only while the argument types in (hover or keyboard focus); at rest the button is still */}
        <span className="caret ml-0.5 inline-block h-[1.1em] w-[2px] bg-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
      </span>
    </a>
  );
}
