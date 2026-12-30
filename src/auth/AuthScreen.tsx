import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { botLoginPoll, botLoginStart, forgetBotLogin, rememberSignIn, startSocialSignIn, type BotLogin, type PendingSignUp } from "../api/social";
import { inMiniApp, miniAppFailure, miniAppSignIn } from "../lib/telegramApp";
import { useLang } from "../i18n";
import { ErrorNote, Field, Input, Spinner } from "../components/form";
import { CitySelect } from "../onboarding/fields";
import { AuthLayout, Consent } from "./parts";

/* #/login and #/register. There are no passwords: people sign in with Telegram or Google.
   Sign-up stays short: a name, a city and consent, then the provider. The choices are applied when
   the person comes back (src/api/social.ts). */

type Mode = "login" | "register";

export function AuthScreen({ mode, next }: { mode: Mode; next?: string }) {
  useLang();
  return <AuthLayout>{mode === "login" ? <LoginForm next={next} /> : <RegisterFlow />}</AuthLayout>;
}

function Heading({ title, text, step }: { title: string; text?: ReactNode; step?: string }) {
  return (
    <div className="mb-7">
      {step && <p className="mb-2 text-[13px] font-medium text-sky">{step}</p>}
      <h1 className="text-[28px] sm:text-[32px]">{title}</h1>
      {text && <p className="mt-2 text-[15px] text-mist">{text}</p>}
    </div>
  );
}

const linkCls = "hit font-semibold text-sky underline-offset-4 hover:text-ink hover:underline";

/* ---------- the two sign-in buttons ---------- */

function TelegramMark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#2AABEE" />
      <path fill="#fff" d="M5.4 11.8 16.9 7.3c.5-.2 1 .1.8.9l-2 9.3c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-3 5.4-4.9c.2-.2 0-.3-.3-.1l-6.7 4.2-2.9-.9c-.6-.2-.6-.6.1-.9Z" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.2-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1 .7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.8V6.5H1.4a12 12 0 0 0 0 10.9l4-3Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.5l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  );
}

/**
 * Telegram and Google buttons. `check` runs before leaving (form checks on sign-up) and returns
 * an error to show, or the sign-up data to remember.
 */
function SocialButtons({ next, check }: { next: string; check?: () => { error: string } | { signUp: PendingSignUp } }) {
  const { t } = useLang();
  const [busy, setBusy] = useState<"google" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Telegram: a sign-in request made in advance, so the button is a plain link that opens the bot at once
  const [req, setReq] = useState<BotLogin | null>(null);
  const [waiting, setWaiting] = useState(false);

  // inside the Telegram Mini App the button signs in with Telegram's own data: opening the bot
  // would close the app (owner, 10 Dec 2026), and Google does not work in Telegram's browser
  const tgApp = inMiniApp();
  const [tgBusy, setTgBusy] = useState(false);
  useEffect(() => {
    if (tgApp) {
      const why = miniAppFailure();
      if (why) setError(t("auth.social.tgAppFailed", { why }));
      return;
    }
    let live = true;
    botLoginStart().then((r) => live && setReq(r));
    return () => {
      live = false;
    };
  }, []);

  // after "Telegram", ask every 2 seconds whether the person confirmed in the bot
  useEffect(() => {
    if (!waiting || !req) return;
    let live = true;
    let timer = 0;
    const tick = async () => {
      const r = await botLoginPoll(req);
      if (!live) return;
      if (r === "ok") return; // signed in: App moves on
      if (r === "expired") {
        setWaiting(false);
        setError(t("auth.social.expired"));
        forgetBotLogin();
        setReq(await botLoginStart(false));
        return;
      }
      timer = window.setTimeout(tick, 2000);
    };
    timer = window.setTimeout(tick, 1500);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [waiting, req, t]);

  /** sign-up form data, null on the sign-in screen, false when the form has an error */
  function signUpData(): PendingSignUp | null | false {
    if (!check) return null;
    const r = check();
    if ("error" in r) {
      setError(r.error);
      return false;
    }
    return r.signUp;
  }

  function telegram(e: MouseEvent) {
    setError(null);
    const signUp = signUpData();
    if (signUp === false || !req) return e.preventDefault();
    rememberSignIn(next, signUp);
    setWaiting(true);
  }

  async function google() {
    setError(null);
    const signUp = signUpData();
    if (signUp === false) return;
    setBusy("google");
    const err = await startSocialSignIn(next, signUp);
    // on success the browser is already leaving for Google
    if (err) {
      setBusy(null);
      setError(t("auth.social.unavailable"));
    }
  }

  const cls =
    "flex min-h-12 w-full items-center justify-center gap-3 rounded-lg border px-5 text-[15px] font-semibold transition-colors disabled:opacity-70";

  if (tgApp)
    return (
      <div className="grid gap-3">
        <button
          type="button"
          disabled={tgBusy}
          onClick={async () => {
            setError(null);
            const signUp = signUpData();
            if (signUp === false) return;
            rememberSignIn(next, signUp);
            setTgBusy(true);
            const r = await miniAppSignIn();
            setTgBusy(false);
            if (r !== "ok") setError(t("auth.social.tgAppFailed", { why: r }));
            // on "ok" the app moves on by itself
          }}
          className={`${cls} border-[#2AABEE]/40 bg-[#2AABEE]/10 text-ink hover:bg-[#2AABEE]/20`}
        >
          {tgBusy ? <Spinner /> : <TelegramMark />} {t("auth.social.telegram")}
        </button>
        <ErrorNote>{error}</ErrorNote>
      </div>
    );

  return (
    <div className="grid gap-3">
      <a
        href={req?.link}
        target="_blank"
        rel="noopener noreferrer"
        aria-disabled={!req}
        onClick={telegram}
        className={`${cls} border-[#2AABEE]/40 bg-[#2AABEE]/10 text-ink hover:bg-[#2AABEE]/20 ${req ? "" : "pointer-events-none opacity-70"}`}
      >
        {req && !waiting ? <TelegramMark /> : <Spinner />} {t("auth.social.telegram")}
      </a>
      {waiting && (
        <div className="rounded-lg border border-[#2AABEE]/40 bg-[#2AABEE]/10 p-4 text-[14px]" role="status">
          <p>{t("auth.social.waiting")}</p>
          <a href={req?.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center font-semibold text-sky hover:underline">
            {t("auth.social.reopen")}
          </a>
        </div>
      )}
      <button type="button" disabled={!!busy} onClick={google} className={`${cls} border-line bg-white text-[#1f1f1f] hover:bg-white/90`}>
        {busy === "google" ? <Spinner /> : <GoogleMark />} {t("auth.social.google")}
      </button>
      <ErrorNote>{error}</ErrorNote>
      <p className="text-[13px] text-mist">{t("auth.social.note")}</p>
    </div>
  );
}

/* ---------- sign in ---------- */

function LoginForm({ next }: { next?: string }) {
  const { t } = useLang();
  const back = next && next.startsWith("#/") ? `#/login?next=${encodeURIComponent(next)}` : "#/login";
  // came from "Register" on a hackathon: say why the sign-in is needed
  const forTeam = !!next && next.includes("register=1");
  // came from the project link the organizers shared (#/submit)
  const forProject = !!next && next.startsWith("#/submit");
  const title = forProject ? t("auth.login.projectTitle") : forTeam ? t("auth.login.teamTitle") : t("auth.login.title");
  const text = forProject ? t("auth.login.projectText") : forTeam ? t("auth.login.teamText") : t("auth.login.text");
  return (
    <>
      <Heading title={title} text={text} />
      <SocialButtons next={back} />
      <p className="mt-6 text-[14px] text-mist">
        {t("auth.login.new")}{" "}
        <a href="#/register" className={linkCls}>
          {t("auth.login.create")}
        </a>
      </p>
    </>
  );
}

/* ---------- sign up ---------- */

function RegisterFlow() {
  const { t } = useLang();
  return (
    <>
      <Heading title={t("auth.register.talentTitle")} text={t("auth.register.talentText")} />
      <TalentForm />
      <p className="mt-6 text-[14px] text-mist">
        {t("auth.register.have")}{" "}
        <a href="#/login" className={linkCls}>
          {t("auth.register.signIn")}
        </a>
      </p>
    </>
  );
}

/* The minimum for an account: a real name and consent. City is optional; the track and the rest
   of the profile are filled in later, in the profile. */
function TalentForm() {
  const { t } = useLang();
  const [f, setF] = useState({ name: "", city: "", consent: false });
  const set = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  const check = () => {
    if (!f.name.trim()) return { error: t("api.noName") };
    if (!f.consent) return { error: t("api.noConsent") };
    return { signUp: { type: "talent", name: f.name.trim(), cat: "", city: f.city, consent: true } as PendingSignUp };
  };

  return (
    <div className="grid gap-4">
      <Field label={t("auth.field.fullName")} hint={t("profile.field.realNameHint")}>
        <Input required autoComplete="name" value={f.name} onChange={(e) => set("name")(e.target.value)} placeholder={t("auth.field.fullNamePh")} maxLength={80} />
      </Field>
      <div className="grid gap-1.5">
        <span className="text-[13px] font-medium text-mist">{t("auth.field.cityOptional")}</span>
        <CitySelect value={f.city} onChange={set("city")} />
      </div>
      <Consent checked={f.consent} onChange={set("consent")} />
      <p className="mt-1 text-[14px] font-semibold">{t("auth.social.finish")}</p>
      <SocialButtons next="#/app/competitions" check={check} />
    </div>
  );
}
