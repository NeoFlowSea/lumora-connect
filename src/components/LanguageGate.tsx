import { useState } from "react";
import { getLang, langChosen, setLang } from "../i18n";
import type { Lang } from "../i18n";
import { LogoTile } from "./Logo";

/* The first time someone opens the site (or the Mini App in Telegram) they pick a language before
   anything else: Uzbek, Russian or English. The pick is saved, and the switch in the header still
   changes it later. The language their phone or Telegram uses is marked as the likely one.
   Owner, 10 Dec 2026: a friend who reads no Uzbek could not register. */

const OPTIONS: { lang: Lang; label: string; hint: string }[] = [
  { lang: "uz", label: "O'zbekcha", hint: "Tilni tanlang" },
  { lang: "ru", label: "Русский", hint: "Выберите язык" },
  { lang: "en", label: "English", hint: "Choose your language" },
];

/** the language the device or Telegram is set to, if it is one of ours */
function guess(): Lang | null {
  const tg = (window as unknown as { Telegram?: { WebApp?: { initDataUnsafe?: { user?: { language_code?: string } } } } }).Telegram?.WebApp?.initDataUnsafe?.user?.language_code;
  for (const code of [tg, ...(navigator.languages ?? [navigator.language])]) {
    const c = (code ?? "").toLowerCase();
    if (c.startsWith("uz")) return "uz";
    if (c.startsWith("ru")) return "ru";
    if (c.startsWith("en")) return "en";
  }
  return null;
}

export function LanguageGate() {
  const [open, setOpen] = useState(() => !langChosen());
  if (!open) return null;
  const likely = guess();

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-paper/95 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="lang-gate-title">
      <div className="w-full max-w-[400px] rounded-2xl border border-line bg-surface p-6 shadow-xl md:p-8">
        <LogoTile size={48} />
        {/* all three languages at once: we don't know which one they read yet */}
        <h2 id="lang-gate-title" className="mt-5 grid gap-0.5 text-[20px] leading-snug">
          {OPTIONS.map((o) => (
            <span key={o.lang} className={o.lang === "uz" ? "" : "text-[16px] font-medium text-mist"}>
              {o.hint}
            </span>
          ))}
        </h2>
        <div className="mt-6 grid gap-2.5">
          {OPTIONS.map((o) => (
            <button
              key={o.lang}
              type="button"
              lang={o.lang}
              onClick={() => {
                setLang(o.lang);
                setOpen(false);
              }}
              className={`flex min-h-14 items-center justify-between rounded-lg border px-5 text-[18px] font-semibold transition-colors ${
                o.lang === (likely ?? getLang()) ? "border-accent bg-tint" : "border-line hover:border-sky hover:bg-tint"
              }`}
            >
              {o.label}
              <span aria-hidden className="text-[13px] font-medium text-mist">
                {o.lang.toUpperCase()}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
