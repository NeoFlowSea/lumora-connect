import { lazy, Suspense, useEffect } from "react";
import { LanguageGate } from "./components/LanguageGate";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastProvider } from "./components/ui";
import { Loading } from "./components/form";
import { Home } from "./site/Home";
import { AppShell, defaultTab, tabsFor } from "./app/AppShell";
import { PublicFrame } from "./pages/PublicFrame";
import { NotFound } from "./pages/NotFound";
import { useReady, useSession } from "./api/hooks";
import { go, useRoute } from "./lib/router";

/* The home page comes with the first visit; everything else loads when it is opened. */
const RoundsPage = lazy(() => import("./site/Rounds").then((m) => ({ default: m.RoundsPage })));
const RoundPage = lazy(() => import("./site/Rounds").then((m) => ({ default: m.RoundPage })));
const AboutPage = lazy(() => import("./site/About").then((m) => ({ default: m.AboutPage })));
const PartnersPage = lazy(() => import("./site/About").then((m) => ({ default: m.PartnersPage })));
const ContactsPage = lazy(() => import("./site/About").then((m) => ({ default: m.ContactsPage })));
const HackathonsTab = lazy(() => import("./app/HackathonsTab").then((m) => ({ default: m.HackathonsTab })));
const ProfileTab = lazy(() => import("./app/ProfileTab").then((m) => ({ default: m.ProfileTab })));
const NotificationsPage = lazy(() => import("./app/Notifications").then((m) => ({ default: m.NotificationsPage })));
const AuthScreen = lazy(() => import("./auth/AuthScreen").then((m) => ({ default: m.AuthScreen })));
const Legal = lazy(() => import("./pages/Legal").then((m) => ({ default: m.Legal })));
const SubmitProject = lazy(() => import("./pages/SubmitProject").then((m) => ({ default: m.SubmitProject })));
const JudgeEntry = lazy(() => import("./pages/JudgeEntry").then((m) => ({ default: m.JudgeEntry })));

// admin is a separate chunk: visitors never download it
const AdminApp = lazy(() => import("./admin/AdminApp").then((m) => ({ default: m.AdminApp })));

/* Routes
   #/                      home
   #/competitions, #/competitions/:id   every hackathon and the page of one, from the database
   #/about, #/partners, #/contacts
   #/privacy, #/terms      legal pages
   #/login, #/register
   #/submit, #/submit/:id  a team lead sends the project (signed in; the link the organizers share)
   #/judge/:token[/:event] a judge link: signs in as that judge, opens #/admin/judging[/:event]
   #/app/competitions[/:id], #/app/profile, #/app/notifications   the participant's account
   #/admin/...             admin (admins only)
   ?to=<id>                open a site page at that section
   Lumora Connect (jobs, companies, swipes) was removed on 29 Dec 2026 by the owner; its old links go home. */

const GONE = ["connect", "jobs", "company", "onboarding"];

export default function App() {
  const { path, query } = useRoute();
  const user = useSession();
  const ready = useReady();
  const [section, sub, extra] = path;

  // route guards: wait for the first load from the database, so a signed-in visitor is not sent to the sign-in page
  useEffect(() => {
    if (GONE.includes(section ?? "")) return go("#/");
    if (!ready) return;
    if (section === "app" || section === "admin") {
      if (!user) go(`#/login?next=${encodeURIComponent(window.location.hash)}`);
      else if (section === "app" && user.kind === "admin") go("#/admin");
      else if (section === "admin" && user.kind !== "admin") go(`#/app/${defaultTab()}`);
      else if (section === "app" && sub && sub !== "notifications" && !tabsFor().some((t) => t.key === sub)) go(`#/app/${defaultTab()}`);
    }
    // the project link: sign in first, then come straight back to the form
    if (section === "submit" && !user) go(`#/login?next=${encodeURIComponent(window.location.hash)}`);
    if ((section === "login" || section === "register") && user) {
      const next = query.next && query.next.startsWith("#/") ? query.next : null;
      if (user.kind === "admin") go(next ?? "#/admin");
      else go(next ?? `#/app/${defaultTab()}`);
    }
  }, [ready, section, sub, extra, user, query.next]);

  let page;
  if (!section || GONE.includes(section)) {
    page = <Home to={query.to} />;
  } else if (section === "competitions") {
    page = sub ? <RoundPage key={sub} id={sub} /> : <RoundsPage to={query.to} />;
  } else if (section === "about" && !sub) {
    page = <AboutPage to={query.to} />;
  } else if (section === "partners" && !sub) {
    page = <PartnersPage to={query.to} />;
  } else if (section === "contacts" && !sub) {
    page = <ContactsPage to={query.to} />;
  } else if (section === "login" || section === "register") {
    page = <AuthScreen mode={section} next={query.next} />;
  } else if (section === "forgot" || section === "reset" || section === "confirm") {
    // sign-in is through Telegram or Google: there are no passwords to reset or emails to confirm
    page = <AuthScreen mode="login" />;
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
  } else if (section === "app" && user && user.kind !== "admin") {
    const tab = sub ?? defaultTab();
    page = (
      <AppShell tab={tab}>
        <div key={`${tab}/${extra ?? ""}`}>
          {tab === "competitions" && <HackathonsTab focusId={extra} />}
          {tab === "profile" && <ProfileTab />}
          {tab === "notifications" && <NotificationsPage />}
        </div>
      </AppShell>
    );
  } else if (section === "app" || section === "admin") {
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
      {/* first visit: pick the language before anything else */}
      <LanguageGate />
    </ToastProvider>
  );
}
