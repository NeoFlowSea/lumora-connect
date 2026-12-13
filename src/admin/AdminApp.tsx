import { useSession } from "../api/hooks";
import type { AdminProfile } from "../api/types";
import { AdminShell, type AdminSection } from "./AdminShell";
import { Overview } from "./Overview";
import { Verification } from "./Verification";
import { Companies } from "./Companies";
import { Users } from "./Users";
import { Opportunities } from "./Opportunities";
import { Audit } from "./Audit";
import { EventsList } from "./events/EventsList";
import { EventEditor } from "./events/EventEditor";
import { EventTeams } from "./events/EventTeams";
import { Checkin } from "./Checkin";
import { Judging } from "./Judging";
import { Results } from "./Results";
import { FormEntries } from "./FormEntries";
import { Projects } from "./Projects";
import { registerArea, useLang } from "../i18n";
import { admin as adminTexts } from "../i18n/dict/admin";

// admin texts load with the admin screens, not with the public site
registerArea("admin", adminTexts);

/* Admin area for #/admin/<section>. path is the hash path after "admin". */
export function AdminApp({ path }: { path: string[] }) {
  useLang(); // every admin screen below re-renders when the language changes
  const [first, second, third] = path;
  const known: AdminSection[] = ["overview", "verification", "companies", "users", "events", "forms", "checkin", "results", "judging", "projects", "opportunities", "audit"];
  const user = useSession();
  const level = user?.kind === "admin" ? (user as AdminProfile).level : null;
  // volunteers only have the desk, judges the judging screen and the sent projects
  const section: AdminSection =
    level === "volunteer"
      ? "checkin"
      : level === "judge" || level === "revoked"
        ? first === "projects"
          ? "projects"
          : "judging"
        : known.includes(first as AdminSection)
          ? (first as AdminSection)
          : "overview";

  let page;
  switch (section) {
    case "verification":
      page = <Verification />;
      break;
    case "companies":
      page = <Companies />;
      break;
    case "users":
      page = <Users />;
      break;
    case "opportunities":
      page = <Opportunities />;
      break;
    case "audit":
      page = <Audit />;
      break;
    case "checkin":
      page = <Checkin />;
      break;
    case "judging":
      page = <Judging initial={second} />;
      break;
    case "forms":
      page = <FormEntries />;
      break;
    case "projects":
      page = <Projects canSwitch={level !== "judge"} />;
      break;
    case "results":
      page = <Results id={second} />;
      break;
    case "events":
      if (!second) page = <EventsList />;
      else if (second === "new") page = <EventEditor />;
      else if (third === "teams") page = <EventTeams id={second} />;
      else page = <EventEditor id={second} />;
      break;
    default:
      page = <Overview />;
  }

  return (
    <AdminShell section={section}>
      <div key={path.join("/")}>{page}</div>
    </AdminShell>
  );
}
