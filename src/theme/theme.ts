import { useSyncExternalStore } from "react";

/* Site look: which palette, and light or dark.
   PALETTE picks the palette family (colours in src/index.css and src/theme/palettes.css):
   - "day": indigo and the logo blue by day, lamp yellow by night; the site pages follow the clock (Dec 2026);
   - "lumora": logo blue and white, light and dark, the design before it (colours only);
   - "classic": the navy design used until December 2026 (dark only).
   To bring back the old look, set PALETTE = "classic" and publish. */
export const PALETTE = "day" as "day" | "lumora" | "classic";

export type Mode = "light" | "dark";
const KEY = "lumora-theme";
const listeners = new Set<() => void>();
let mode: Mode = read();

function read(): Mode {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/** set the attributes on <html> and the browser bar colour */
export function applyTheme() {
  const root = document.documentElement;
  root.dataset.palette = PALETTE;
  root.dataset.theme = PALETTE === "classic" ? "dark" : mode;
  const bar = getComputedStyle(root).getPropertyValue("--color-paper").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar || "#f4f7ff");
}

export function setMode(next: Mode) {
  mode = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* private mode: the choice lasts this visit */
  }
  applyTheme();
  listeners.forEach((l) => l());
}

export function useMode(): [Mode, (m: Mode) => void] {
  const m = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mode,
  );
  return [m, setMode];
}

/** the classic palette has no light version, so there is nothing to switch */
export const CAN_SWITCH = PALETTE !== "classic";
