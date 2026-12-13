import { useEffect, useRef, useState } from "react";
import { Gavel } from "lucide-react";
import { useSession } from "../api/hooks";
import { judgeLogin } from "../api/social";
import type { AdminProfile } from "../api/types";
import { Card, Spinner } from "../components/form";
import { btn } from "../components/ui";
import { t, useLang } from "../i18n";
import { go } from "../lib/router";

/* #/judge/<token>[/<event id>]: a judge link from the organizers (supabase/migrations/0035). It signs the
   browser in as the link's judge account, with no registration, and opens the judging screen.
   Someone already signed in with another account is asked first, so an organizer opening the
   link to test it is not signed out by surprise. */

export function JudgeEntry({ token, eventId }: { token: string; eventId?: string }) {
  useLang();
  const user = useSession();
  const isJudge = user?.kind === "admin" && (user as AdminProfile).level === "judge";
  const [state, setState] = useState<"ask" | "working" | "done" | "bad" | "error">(user && !isJudge ? "ask" : "working");
  const started = useRef(false);

  async function start() {
    if (started.current) return;
    started.current = true;
    setState("working");
    const r = await judgeLogin(token);
    setState(r === "ok" ? "done" : r);
    if (r !== "ok") started.current = false;
  }

  useEffect(() => {
    if (state === "working" && !started.current) void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // once the judge account is loaded, open the judging screen
  useEffect(() => {
    if (state === "done" && user?.kind === "admin") go(eventId ? `#/admin/judging/${eventId}` : "#/admin/judging");
  }, [state, user]);

  return (
    <div className="mx-auto grid min-h-[60svh] max-w-[520px] place-items-center px-5 py-12">
      <Card className="w-full p-6 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-tint text-sky">
          <Gavel size={22} aria-hidden />
        </span>
        <h1 className="mt-4 text-[22px]">{t("app.judgeIn.title")}</h1>
        {state === "ask" ? (
          <>
            <p className="mt-2 text-[15px] text-mist">{t("app.judgeIn.switch")}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => void start()} className={btn.primary}>
                {t("app.judgeIn.continue")}
              </button>
              <button type="button" onClick={() => go("#/admin")} className={btn.ghost}>
                {t("app.judgeIn.stay")}
              </button>
            </div>
          </>
        ) : state === "bad" ? (
          <p className="mt-2 text-[15px] text-mist">{t("app.judgeIn.bad")}</p>
        ) : state === "error" ? (
          <>
            <p className="mt-2 text-[15px] text-mist">{t("app.judgeIn.error")}</p>
            <button type="button" onClick={() => void start()} className={`${btn.primary} mt-5`}>
              {t("app.judgeIn.retry")}
            </button>
          </>
        ) : (
          <p className="mt-3 inline-flex items-center gap-2 text-[15px] text-mist">
            <Spinner /> {t("app.judgeIn.working")}
          </p>
        )}
      </Card>
    </div>
  );
}
