import { supabase } from "./supabase";
import { apiError } from "./index";

/* Answers of the Google Form for the 13 December rounds, mirrored from the sheet into a separate
   table (supabase/migrations/0023). Not linked to platform accounts, teams or the bot. */

export type FormEntry = {
  id: number;
  hackathonId: string | null;
  city: string;
  submittedAt: string | null;
  hasTeam: boolean | null;
  leadName: string;
  leadTg: string;
  phone: string;
  teamName: string;
  membersRaw: string;
  experience: string;
  motivation: string;
  /** checked by hand (migration 0025); checkedMembers replaces the list read from the text when set */
  checked?: boolean;
  checkedMembers?: { name: string; phone: string; tg: string }[] | null;
  /** a test answer (the organizers' own, migration 0026): shown, but left out of numbers and exports */
  test?: boolean;
};
/** a Telegram username on the platform: with an account, and/or in a team of the 13 December rounds */
export type PlatformUser = { u: string; account: boolean; team: string | null; hid: string | null };
export type FormSync = { finishedAt: string | null; rows: number | null; error: string | null } | null;

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw apiError(error.message);
  return data as T;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const forms = {
  list: () => call<{ sync: FormSync; entries: FormEntry[]; platform?: PlatformUser[] }>("adm_form_entries"),
  /** fetch the sheet again: the database asks Google, then reads the answer a moment later */
  async sync(): Promise<{ status: string; rows?: number; error?: string }> {
    await call("adm_form_sync", { step: "start" });
    for (let i = 0; i < 12; i++) {
      await wait(1500);
      const r = await call<{ status: string; rows?: number; error?: string }>("adm_form_sync", { step: "finish" });
      if (r.status !== "pending") return r;
    }
    return { status: "failed", error: "timeout" };
  },
};

export { parseMembers, leadListed, leadIndex, formatPhone, peopleIn, normTg, type Member } from "../lib/formMembers";
