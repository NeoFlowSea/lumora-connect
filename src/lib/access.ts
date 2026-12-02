import type { AdminProfile, User } from "../api/types";

/* Lumora Connect (companies, swipes, jobs, matches) is not open yet. The Lumora site and hackathon
   registration work for everyone; Connect pages show "coming soon", and only super admins can
   look inside. Set CONNECT_LAUNCHED to true on launch day. */
export const CONNECT_LAUNCHED = false;

export function canSeeConnect(user: User | null | undefined): boolean {
  return CONNECT_LAUNCHED || (user?.kind === "admin" && (user as AdminProfile).level === "super");
}
