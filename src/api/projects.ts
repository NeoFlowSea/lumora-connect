import { supabase } from "./supabase";
import { apiError } from "./index";
import { t } from "../i18n";

/* Projects sent by team leads through the #/submit link (supabase/migrations/0031).
   A lead types the team name (nobody picks a team from a list) and sends a description, a link
   to the code and the presentation as a file or a link. Files go to the private bucket
   "project-slides" into the sender's own folder; admins and judges open them with a short-lived link. */

export type ProjectEvent = { id: string; title: string; city: string; start: string };
export type Project = {
  id: string;
  hackathonId: string;
  teamName: string;
  description: string;
  projectUrl: string;
  slidesUrl: string;
  slidesPath: string;
  slidesName: string;
  createdAt: string;
  updatedAt: string;
};
export type AdminProject = Project & {
  by: string;
  tg: string | null;
  email: string | null;
  sameName: number;
};
export type ProjectInput = { teamName: string; description: string; projectUrl: string; slidesUrl: string; slidesPath: string; slidesName: string };

export const SLIDES_BUCKET = "project-slides";
export const SLIDES_MAX_MB = 50;
/** presentation files the bucket accepts, by extension */
export const SLIDES_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odp: "application/vnd.oasis.opendocument.presentation",
  key: "application/vnd.apple.keynote",
};

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw apiError(error.message);
  return data as T;
}

const ext = (name: string) => (name.split(".").pop() ?? "").toLowerCase();

export const projects = {
  events: () => call<ProjectEvent[]>("proj_events"),
  mine: (hid: string) => call<Project | null>("proj_mine", { hid }),
  submit: (hid: string, p: ProjectInput) =>
    call<Project>("proj_submit", {
      hid,
      tname: p.teamName,
      descr: p.description,
      purl: p.projectUrl,
      surl: p.slidesUrl,
      spath: p.slidesPath,
      sname: p.slidesName,
    }),

  /** check a presentation file before uploading; returns an error text or null */
  checkFile(file: File): string | null {
    if (!SLIDES_TYPES[ext(file.name)]) return t("api.slidesType");
    if (file.size > SLIDES_MAX_MB * 1024 * 1024) return t("api.slidesTooBig", { v: SLIDES_MAX_MB });
    return null;
  },

  /** upload a presentation into the signed-in person's folder; returns the stored path */
  async upload(userId: string, hid: string, file: File): Promise<string> {
    const bad = projects.checkFile(file);
    if (bad) throw new Error(bad);
    const e = ext(file.name);
    // storage keys must be plain: keep latin letters, digits, dots and dashes of the original name
    const base = file.name.slice(0, -(e.length + 1)).replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "slides";
    const path = `${userId}/${hid}/${Date.now()}-${base}.${e}`;
    const { error } = await supabase.storage.from(SLIDES_BUCKET).upload(path, file, { contentType: SLIDES_TYPES[e], upsert: false });
    if (error) throw new Error(t("api.slidesUploadFailed"));
    return path;
  },

  /** a link to open a stored presentation for an hour (sender, judges and admins) */
  async fileLink(path: string): Promise<string> {
    const { data, error } = await supabase.storage.from(SLIDES_BUCKET).createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) throw new Error(t("api.serverError"));
    return data.signedUrl;
  },

  forAdmin: (hid: string) => call<AdminProject[]>("adm_projects", { hid }),
  /** is sending open for the event (an admin switch, migration 0032) */
  isOpen: (hid: string) => call<boolean>("adm_projects_open", { hid }),
  setOpen: (hid: string, val: boolean) => call<void>("ev_set_flag", { hid, flag: "projectsOpen", val }),
  /** the organizers' order of team names for the judges and this page (migration 0034) */
  teamOrder: (hid: string) => call<string[]>("adm_team_order", { hid }),
  setTeamOrder: (hid: string, names: string[]) => call<string[]>("adm_set_team_order", { hid, names }),
};
