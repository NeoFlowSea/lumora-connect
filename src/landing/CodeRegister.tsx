import { useState } from "react";
import { t, useLang } from "../i18n";

/* The Register button written as a line of code: register(team). With a city, on hover the
   city types itself in as an argument: register(team, "Namangan"); a click shows running… for a moment and
   then opens the form. Screen readers hear the plain "Register". The monospace font is the
   system one (owner's request; the font rule says Onest everywhere). */
export function CodeRegister({ href, wide = false, city, label }: { href: string; wide?: boolean; city?: string; label?: string }) {
  useLang();
  const [running, setRunning] = useState(false);
  const arg = city ? `, "${city}"` : "";

  return (
    <a
      href={href}
      aria-label={label ?? t("home.hero.register")}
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
      className={`group inline-flex min-h-14 items-center whitespace-nowrap rounded-lg bg-go px-6 font-mono text-[17px] text-white transition-colors hover:bg-go-deep ${wide ? "w-full justify-center md:text-[19px]" : city ? "w-[calc(26.5ch+2.5rem)] max-w-full justify-start px-5" : "justify-center"}`}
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
              className="inline-block max-w-0 overflow-hidden align-bottom text-[#d9f99d] transition-[max-width] duration-500 ease-[steps(12)] group-hover:max-w-[18ch] group-focus-visible:max-w-[18ch] motion-reduce:transition-none"
            >
              {arg}
            </span>
            <span className="text-white/75">)</span>
          </>
        )}
      </span>
    </a>
  );
}
