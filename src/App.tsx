import { lazy, Suspense, useEffect, useState } from "react";
import { Splash } from "./components/Splash";
import { LanguageGate } from "./components/LanguageGate";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastProvider } from "./components/ui";
import { Loading } from "./components/form";
import { Home } from "./landing/Home";
import { AboutPage, ContactsPage, HackathonsPage } from "./landing/pages";
import { PartnersPage } from "./landing/Partners";
import { AppShell, defaultTab, tabsFor } from "./app/AppShell";
import { PublicFrame } from "./pages/PublicFrame";
import { NotFound } from "./pages/NotFound";

/* The Lumora site pages load with the first visit; everything else (Connect, the app, sign-in,
   onboarding, legal pages) loads when it is opened, so the first visit downloads much less. */
const Landing = lazy(() => import("./landing/Landing").then((m) => ({ default: m.Landing })));
const Swipe = lazy(() => import("./app/Swipe").then((m) => ({ default: m.Swipe })));
const HackathonsTab = lazy(() => import("./app/HackathonsTab").then((m) => ({ default: m.HackathonsTab })));
const ProfileTab = lazy(() => import("./app/ProfileTab").then((m) => ({ default: m.ProfileTab })));
const Dashboard = lazy(() => import("./app/Dashboard").then((m) => ({ default: m.Dashboard })));
const Inbox = lazy(() => import("./app/Inbox").then((m) => ({ default: m.Inbox })));
const NotificationsPage = lazy(() => import("./app/Notifications").then((m) => ({ default: m.NotificationsPage })));
const JobsBrowser = lazy(() => import("./app/JobsBrowser").then((m) => ({ default: m.JobsBrowser })));
const JobPage = lazy(() => import("./app/JobPage").then((m) => ({ default: m.JobPage })));
const CompanyPage = lazy(() => import("./app/CompanyPage").then((m) => ({ default: m.CompanyPage })));
const TalentPage = lazy(() => import("./app/TalentPage").then((m) => ({ default: m.TalentPage })));
const AuthScreen = lazy(() => import("./auth/AuthScreen").then((m) => ({ default: m.AuthScreen })));
const Onboarding = lazy(() => import("./onboarding/Onboarding").then((m) => ({ default: m.Onboarding })));
const Legal = lazy(() => import("./pages/Legal").then((m) => ({ default: m.Legal })));
const SubmitProject = lazy(() => import("./pages/SubmitProject").then((m) => ({ default: m.SubmitProject })));
const JudgeEntry = lazy(() => import("./pages/JudgeEntry").then((m) => ({ default: m.JudgeEntry })));
import { ComingSoon } from "./pages/ComingSoon";
import { canSeeConnect } from "./lib/access";
import { inMiniApp } from "./lib/telegramApp";
import { useReady, useSession } from "./api/hooks";
import { go, legacyAnchor, useRoute } from "./lib/router";

// admin is a separate chunk: visitors never download it
const AdminApp = lazy(() => import("./admin/AdminApp").then((m) => ({ default: m.AdminApp })));

/* Routes
   #/                      Lumora home (about Lumora, rounds, contacts)
   #/about, #/hackathons, #/partners, #/contacts   Lumora pages
   #/connect               Lumora Connect landing
   ?to=<id> on either      open at that section; old anchors like "#talent" go to the Connect page
   #/jobs, #/jobs/:id      opportunities, public
   #/company/:id           company page, public
   #/privacy, #/terms      legal pages
   #/login, #/register, #/forgot, #/reset?token=, #/confirm?token=
   #/onboarding            first steps after sign-up
   #/submit, #/submit/:id  a team lead sends the project (signed in; the link the organizers share)
   #/judge/:token[/:event] a judge link: signs in as that judge, opens #/admin/judging[/:event]
   #/app/<tab>/...         talent and company app (signed in)
   #/app/talent/:id        talent page (signed in)
   #/admin/...             admin (admins only)
   anything else           404 */

const APP_EXTRA = ["inbox", "notifications", "talent", "jobs", "company"];

export default function App() {
  // the launch intro plays on every visit, but not inside the Telegram Mini App
  const [intro, setIntro] = useState(() => !inMiniApp());
  const { path, query } = useRoute();
  const user = useSession();
  const ready = useReady();
  const [section, sub, extra] = path;

  // anchors from the old single landing now live on the Connect page
  useEffect(() => {
    if (section) return;
    const moved = legacyAnchor(window.location.hash);
    if (moved) window.location.replace(moved);
  }, [section]);

  // route guards: wait for the first load from the database, so a signed-in visitor is not sent to the sign-in page
  useEffect(() => {
    if (!ready) return;
    if (section === "app" || section === "admin" || section === "onboarding") {
      if (!user) go(`#/login?next=${encodeURIComponent(window.location.hash)}`);
      else if ((section === "app" || section === "onboarding") && user.kind === "admin" && !(sub === "talent" && extra)) go("#/admin");
      else if (section === "admin" && user.kind !== "admin") go(`#/app/${defaultTab(user)}`);
      else if (section === "app" && sub && !tabsFor(user).some((t) => t.key === sub) && !APP_EXTRA.includes(sub)) go(`#/app/${defaultTab(user)}`);
      // the app's jobs and company pages are the public ones, shown inside the shell
      else if (section === "app" && sub === "jobs") go(extra ? `#/jobs/${extra}` : "#/jobs");
      else if (section === "app" && sub === "company" && extra) go(`#/company/${extra}`);
    }
    // the project link: sign in first, then come straight back to the form
    if (section === "submit" && !user) go(`#/login?next=${encodeURIComponent(window.location.hash)}`);
    if ((section === "login" || section === "register") && user) {
      const next = query.next && query.next.startsWith("#/") ? query.next : null;
      if (user.kind === "admin") go(next ?? "#/admin");
      else go(next ?? `#/app/${defaultTab(user)}`);
    }
  }, [ready, section, sub, extra, user, query.next]);

  // Lumora Connect is not open yet: its pages say "coming soon" (src/lib/access.ts)
  const connectPage = (section === "connect" && !sub) || section === "jobs" || (section === "company" && !!sub);

  let page;
  if (connectPage && !canSeeConnect(user)) {
    page = <ComingSoon />;
  } else if (!section) {
    page = <Home to={query.to} />;
  } else if (section === "connect" && !sub) {
    page = <Landing to={query.to} />;
  } else if (section === "about" && !sub) {
    page = <AboutPage to={query.to} />;
  } else if (section === "hackathons" && !sub) {
    page = <HackathonsPage to={query.to} />;
  } else if (section === "partners" && !sub) {
    page = <PartnersPage to={query.to} />;
  } else if (section === "contacts" && !sub) {
    page = <ContactsPage to={query.to} />;
  } else if (section === "login" || section === "register") {
    page = <AuthScreen mode={section} next={query.next} initialType={query.type === "company" ? "company" : query.type === "talent" ? "talent" : undefined} />;
  } else if (section === "forgot") {
    // sign-in is through Telegram or Google: there are no passwords to reset or emails to confirm
    page = <AuthScreen mode="login" />;
  } else if (section === "reset") {
    page = <AuthScreen mode="login" />;
  } else if (section === "confirm") {
    page = <AuthScreen mode="login" />;
  } else if (section === "onboarding" && user && user.kind !== "admin") {
    page = <Onboarding />;
  } else if (section === "jobs") {
    page = <PublicFrame>{sub ? <JobPage key={sub} id={sub} /> : <JobsBrowser />}</PublicFrame>;
  } else if (section === "company" && sub) {
    page = (
      <PublicFrame>
        <CompanyPage key={sub} id={sub} />
      </PublicFrame>
    );
  } else if (section === "judge" && sub) {
    page = (
      <PublicFrame bare>
        <JudgeEntry token={sub} eventId={extra} />
      </PublicFrame>
    );
  } else if (section === "submit") {
    page = (
      <PublicFrame bare>
        <SubmitProject eventId={sub} />
      </PublicFrame>
    );
  } else if (section === "privacy" || section === "terms") {
    page = (
      <PublicFrame bare>
        <Legal kind={section} />
      </PublicFrame>
    );
  } else if (section === "admin" && user?.kind === "admin") {
    page = (
      <Suspense fallback={<div className="grid min-h-[100svh] place-items-center bg-paper"><Loading /></div>}>
        <AdminApp path={path.slice(1)} />
      </Suspense>
    );
  } else if (section === "app" && sub === "talent" && extra && user?.kind === "admin") {
    page = (
      <PublicFrame bare>
        <div className="mx-auto max-w-[1240px] px-5 pb-16 pt-6 md:px-8">
          <TalentPage key={extra} id={extra} />
        </div>
      </PublicFrame>
    );
  } else if (section === "app" && user && user.kind !== "admin") {
    const tab = sub ?? defaultTab(user);
    page = (
      <AppShell tab={tab === "talent" ? (user.kind === "company" ? "swipe" : "profile") : tab}>
        <div key={`${tab}/${extra ?? ""}`}>
          {tab === "swipe" && <Swipe />}
          {tab === "opportunities" && <JobsBrowser />}
          {tab === "dashboard" && <Dashboard />}
          {tab === "hackathons" && <HackathonsTab focusId={extra} />}
          {tab === "profile" && <ProfileTab />}
          {tab === "inbox" && <Inbox matchId={extra} />}
          {tab === "notifications" && <NotificationsPage />}
          {tab === "talent" && extra && <TalentPage id={extra} />}
        </div>
      </AppShell>
    );
  } else if (section === "app" || section === "admin" || section === "onboarding") {
    page = <div className="min-h-[100svh] bg-paper" />; // guard is redirecting
  } else {
    page = (
      <PublicFrame bare>
        <NotFound />
      </PublicFrame>
    );
  }

  return (
    <ToastProvider>
      <ErrorBoundary resetKey={window.location.hash}>
        <Suspense fallback={<div className="grid min-h-[100svh] place-items-center bg-paper"><Loading /></div>}>{page}</Suspense>
      </ErrorBoundary>
      {intro && <Splash onDone={() => setIntro(false)} />}
      {/* first visit: pick the language before anything else (after the intro) */}
      {!intro && <LanguageGate />}
    </ToastProvider>
  );
}
