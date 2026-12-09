import { supabase } from "../api/supabase";

/* The site as a Telegram Mini App. The bot opens <site>?tg=1&go=<page>; Telegram adds the signed
   launch data (tgWebAppData) to the address after #. Before the app renders we:
   1. load Telegram's script and tell Telegram the app is ready (full height),
   2. sign in with that launch data (the bot checks Telegram's signature: action "webapp_login"),
   3. put the page to open into the address, so the hash router works as usual.
   Outside Telegram none of this runs. */

const KEY = "lumora-tg-init";
const SDK = "https://telegram.org/js/telegram-web-app.js";

type TgWebApp = { ready(): void; expand(): void; initData: string; colorScheme?: "light" | "dark" };
declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

export const inMiniApp = () => new URLSearchParams(location.search).get("tg") === "1";

function loadSdk(): Promise<void> {
  return new Promise((resolve) => {
    if (window.Telegram?.WebApp) return resolve();
    const s = document.createElement("script");
    s.src = SDK;
    s.async = true;
    const done = () => resolve();
    s.onload = done;
    s.onerror = done;
    window.setTimeout(done, 3000); // never hold the app for long
    document.head.appendChild(s);
  });
}

export async function startMiniApp(): Promise<void> {
  if (!inMiniApp()) return;
  const fromHash = new URLSearchParams(location.hash.slice(1)).get("tgWebAppData");
  let initData = fromHash ?? "";
  try {
    if (fromHash) sessionStorage.setItem(KEY, fromHash);
    else initData = sessionStorage.getItem(KEY) ?? "";
  } catch {
    /* private mode: keep what we have */
  }

  await loadSdk();
  const app = window.Telegram?.WebApp;
  try {
    app?.ready();
    app?.expand();
  } catch {
    /* an old Telegram: the app still works */
  }
  if (!initData && app?.initData) initData = app.initData;

  // the launch data stays out of the address; open the page the bot asked for
  if (fromHash) {
    const go = new URLSearchParams(location.search).get("go") || "/app/hackathons";
    history.replaceState(null, "", `${location.pathname}?tg=1#${go.startsWith("/") ? go : `/${go}`}`);
  }

  if (!initData) return;
  const { data: s } = await supabase.auth.getSession();
  if (s.session) return;
  try {
    const { data, error } = await supabase.functions.invoke("tg-bot", { body: { action: "webapp_login", initData } });
    if (error || data?.status !== "ok" || !data.token_hash) return;
    await supabase.auth.verifyOtp({ type: "email", token_hash: data.token_hash });
  } catch {
    /* the sign-in page is still there as a fallback */
  }
}
