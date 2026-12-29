import { t } from "../i18n";
import { categories } from "../data";

/* Option lists shared by sign-up, onboarding and the profile editor.
   Values are stored in English (like the seeded data); labels come from the "profile" dictionary. */

/** translated label for a stored value, or the value itself when there is no translation (custom entries) */
export function lbl(prefix: string, value: string): string {
  if (!value) return value;
  const key = `profile.${prefix}.${value}`;
  const s = t(key);
  return s === key ? value : s;
}

export const TRACKS = categories.map((c) => c.name);
/** shared track labels live in src/i18n (common.track.*); re-exported so every screen here uses the same ones */
export { trackLabel } from "../i18n";

export const CITIES = [
  "Tashkent",
  "Samarkand",
  "Bukhara",
  "Fergana",
  "Andijan",
  "Namangan",
  "Nukus",
  "Karshi",
  "Termez",
  "Jizzakh",
  "Guliston",
  "Navoi",
  "Urgench",
  "Chirchiq",
  "Angren",
];
export const cityLabel = (v: string) => lbl("city", v);
