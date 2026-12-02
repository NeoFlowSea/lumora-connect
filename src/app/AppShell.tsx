import { hideCls, useHideOnScroll } from "../lib/useHideOnScroll";
import { ThemeToggle } from "../components/ThemeToggle";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Stable } from "../i18n/Stable";
import { Briefcase, Home, Layers, LayoutDashboard, LogOut, MessageCircle, Trophy, User as UserIcon } from "lucide-react";
import { Wordmark } from "../components/Logo";
import { NotificationBell } from "./Notifications";
import { api } from "../api";
import { useSession } from "../api/hooks";
import type { User } from "../api/types";
import { go } from "../lib/router";
import { t, useLang } from "../i18n";
import { LangSwitch } from "../components/LangSwitch";
import { CONNECT_LAUNCHED } from "../lib/access";

export type TabDef = { key: string; k: string; label: string; icon: typeof Layers };

/* labels are short on purpose: four of them share a 375px tab bar */

export function tabsFor(user: User): TabDef[] {
  // until Lumora Connect opens, the app is hackathons and the profile
  if (!CONNECT_LAUNCHED) {
    return [
      { key: "hackathons", k: "common.nav.events", label: t("common.nav.events"), icon: Trophy },
      { key: "profile", k: "common.nav.profile", label: t("common.nav.profile"), icon: UserIcon },
    ];
  }
  if (user.kind === "company") {
    return [
      { key: "swipe", k: "common.nav.swipe", label: t("common.nav.swipe"), icon: Layers },
      { key: "dashboard", k: "common.nav.dashboard", label: t("common.nav.dashboard"), icon: LayoutDashboard },
      { key: "hackathons", k: "common.nav.events", label: t("common.nav.events"), icon: Trophy },
      { key: "profile", k: "common.nav.profile", label: t("common.nav.profile"), icon: UserIcon },
    ];
  }
  return [
    { key: "swipe", k: "common.nav.swipe", label: t("common.nav.swipe"), icon: Layers },
    { key: "opportunities", k: "common.nav.jobs", label: t("common.nav.jobs"), icon: Briefcase },
    { key: "hackathons", k: "common.nav.events", label: t("common.nav.events"), icon: Trophy },
    { key: "profile", k: "common.nav.profile", label: t("common.nav.profile"), icon: UserIcon },
  ];
}

export function defaultTab(user: User): string {
  if (!CONNECT_LAUNCHED) return "hackathons";
  if (user.kind === "company" && user.status !== "approved") return "dashboard";
  return "swipe";
}

export function AppShell({ tab, children }: { tab: string; children: ReactNode }) {
  const user = useSession();
  useLang();
  const hidden = useHideOnScroll();
  if (!user) return null;
  const tabs = tabsFor(user);

  async function signOut() {
    await api.auth.logout();
    go("#/");
  }

  return (
    <div className="min-h-[100svh] bg-cloud">
      <header className={`fixed inset-x-0 top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-xl ${hideCls(hidden)}`}>
        <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-4 px-5 md:gap-6 md:px-8">
          <button onClick={() => go("#/")} aria-label={t("common.nav.backToSite")} className="shrink-0">
            <Wordmark size={30} />
          </button>
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            <button
              onClick={() => go("#/")}
              title={t("common.nav.lumoraHome")}
              className="flex items-center gap-2 rounded-lg px-3.5 py-2 text-[14px] font-semibold text-mist transition-colors hover:bg-tint hover:text-ink"
            >
              <Home size={16} />
              Lumora
            </button>
            <span aria-hidden className="mx-1 h-5 w-px bg-line" />
            {tabs.map((t) => {
              const on = t.key === tab;
              return (
                <button
                  key={t.key}
                  onClick={() => go(`#/app/${t.key}`)}
                  className={`relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-[14px] font-semibold transition-colors ${on ? "text-accent" : "text-mist hover:text-ink"}`}
                >
                  {on && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-lg bg-tint" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                  <t.icon size={16} className="relative" />
                  <span className="relative text-left"><Stable k={t.k} /></span>
                </button>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-1.5 md:gap-2">
            <button
              onClick={() => go("#/")}
              aria-label={t("common.nav.lumoraHome")}
              title={t("common.nav.lumoraHome")}
              className="grid h-10 w-10 place-items-center rounded-full text-mist transition-colors hover:bg-tint hover:text-ink md:hidden"
            >
              <Home size={19} />
            </button>
            {CONNECT_LAUNCHED && (
            <button
              onClick={() => go("#/app/inbox")}
              aria-label={t("common.nav.inbox")}
              className={`grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-tint ${tab === "inbox" ? "text-accent" : "text-mist hover:text-ink"}`}
            >
              <MessageCircle size={19} />
            </button>
            )}
            <NotificationBell />
            <ThemeToggle />
            <LangSwitch className="hidden sm:inline-flex" />
            <LangSwitch compact className="sm:hidden" />
            <span className="ml-1 hidden max-w-[160px] truncate rounded-full border border-line px-3 py-1 text-[12px] font-semibold text-mist lg:block" title={user.email}>
              {user.name}
            </span>
            <button onClick={signOut} aria-label={t("common.nav.signOut")} title={t("common.nav.signOut")} className="hidden h-10 sm:grid w-10 place-items-center rounded-full text-mist transition-colors hover:bg-tint hover:text-ink">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      {user.kind === "company" && user.status !== "approved" && (
        <div className={`fixed inset-x-0 top-16 z-30 border-b border-accent/30 bg-accent/10 px-5 py-2 text-center text-[12px] text-accent backdrop-blur transition-transform duration-300 ease-out md:text-[13px] ${hidden ? "-translate-y-16" : ""}`}>
          {user.status === "pending" ? t("app.shell.pending") : t("app.shell.rejected", { note: user.statusNote || "—" })}
        </div>
      )}

      <main className={`mx-auto max-w-[1240px] px-5 pb-28 md:px-8 md:pb-16 ${user.kind === "company" && user.status !== "approved" ? "pt-32" : "pt-24"}`}>{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t) => {
            const on = t.key === tab;
            return (
              <button
                key={t.key}
                onClick={() => go(`#/app/${t.key}`)}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-1 py-2 text-[12px] font-semibold ${on ? "text-accent" : "text-mist"}`}
              >
                <motion.span animate={{ scale: on ? 1.15 : 1 }} transition={{ type: "spring", stiffness: 400, damping: 20 }}>
                  <t.icon size={22} />
                </motion.span>
                <span className="max-w-full truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
