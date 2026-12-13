import { supabase } from "./supabase";

/* Sign-in through the Lumora bot or Google. Before leaving, the site remembers where to come
   back to and, for a new account, what the person filled in on the sign-up screen (student or
   company, name, track, city, consent). When the session appears, finishSocialSignIn applies
   those choices and opens the next screen.

   Telegram goes through the bot (supabase/functions/tg-bot), not Telegram's login page:
   1. botLoginStart() makes a one-time request: { id, secret, link }
   2. the person opens link (t.me/Lumora_connect_bot?start=l_<id>) and taps "Confirm sign-in"
   3. botLoginPoll(id, secret) sees the confirmation and signs the browser in.
   Only the browser that holds the secret can finish the sign-in. */

export type SocialProvider = "telegram" | "google";

/** what the sign-up screen collected before the redirect */
export type PendingSignUp =
  | { type: "talent"; name: string; cat: string; city: string; consent: boolean }
  | { type: "company"; name: string; orgKind: "company" | "organization"; city: string; consent: boolean };

type Pending = { next: string; signUp: PendingSignUp | null; at: number };

const KEY = "lumora-after-sign-in";
const BOT_KEY = "lumora-bot-login";

function read(): Pending | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Pending;
    // a choice older than an hour is stale: the person gave up and came back another day
    return Date.now() - p.at < 3_600_000 ? p : null;
  } catch {
    return null;
  }
}

/** remember where to go after signing in, and the sign-up choices */
export function rememberSignIn(next: string, signUp: PendingSignUp | null) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ next, signUp, at: Date.now() } satisfies Pending));
  } catch {
    /* private mode: the account still works, the sign-up choices are asked again in onboarding */
  }
}

/** leave for Google; the browser comes back to this site's address */
export async function startSocialSignIn(next: string, signUp: PendingSignUp | null): Promise<string | null> {
  rememberSignIn(next, signUp);
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}${window.location.pathname}` },
  });
  return error ? error.message : null;
}

/* ---------- Telegram through the bot ---------- */

export type BotLogin = { id: string; secret: string; link: string; at: number };

/** a fresh sign-in request, or the one this tab already started (after coming back from Telegram) */
export async function botLoginStart(reuse = true): Promise<BotLogin | null> {
  if (reuse) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(BOT_KEY) ?? "null") as BotLogin | null;
      if (saved && Date.now() - saved.at < 8 * 60_000) return saved;
    } catch {
      /* ignore */
    }
  }
  const { data, error } = await supabase.functions.invoke("tg-bot", { body: { action: "login_start" } });
  if (error || !data?.id) return null;
  const req: BotLogin = { id: data.id, secret: data.secret, link: data.link, at: Date.now() };
  try {
    sessionStorage.setItem(BOT_KEY, JSON.stringify(req));
  } catch {
    /* ignore */
  }
  return req;
}

export function forgetBotLogin() {
  try {
    sessionStorage.removeItem(BOT_KEY);
  } catch {
    /* ignore */
  }
}

/** "ok" once the browser is signed in */
export async function botLoginPoll(req: BotLogin): Promise<"waiting" | "expired" | "error" | "ok"> {
  const { data, error } = await supabase.functions.invoke("tg-bot", { body: { action: "login_poll", id: req.id, secret: req.secret } });
  if (error || !data?.status) return "error";
  if (data.status !== "ok") return data.status;
  forgetBotLogin();
  const { error: e2 } = await supabase.auth.verifyOtp({ type: "email", token_hash: data.token_hash });
  return e2 ? "error" : "ok";
}

/** called once after the person comes back signed in */
export async function finishSocialSignIn(): Promise<void> {
  const p = read();
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  if (!p) return;
  const s = p.signUp;
  if (s) {
    await supabase.rpc("choose_kind", { new_kind: s.type, org_kind: s.type === "company" ? s.orgKind : "company", consent: s.consent });
    const patch: Record<string, unknown> = {};
    if (s.name.trim()) patch.name = s.name.trim();
    if (s.city) patch.city = s.city;
    if (s.type === "talent") {
      if (s.cat) patch.cat = s.cat;
      if (s.city) patch.region = s.city;
    }
    await supabase.rpc("update_me", { patch });
  }
  window.location.hash = p.next;
}

/** a judge link #/judge/<token> (migration 0035): the bot gives a session of the link's judge account */
export async function judgeLogin(token: string): Promise<"ok" | "bad" | "error"> {
  const { data, error } = await supabase.functions.invoke("tg-bot", { body: { action: "judge_login", token } });
  if (error) return "error";
  if (data?.status === "bad") return "bad";
  if (data?.status !== "ok" || !data.token_hash) return "error";
  const { error: e2 } = await supabase.auth.verifyOtp({ type: "email", token_hash: data.token_hash });
  return e2 ? "error" : "ok";
}
