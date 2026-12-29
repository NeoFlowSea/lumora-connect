import { useSyncExternalStore } from "react";

/* Light or dark. The colours are tokens in src/index.css; dark mode redefines them there. */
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

/** set the attribute on <html> and the browser bar colour */
export function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = mode;
  const bar = getComputedStyle(root).getPropertyValue("--color-paper").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar || "#ffffff");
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
