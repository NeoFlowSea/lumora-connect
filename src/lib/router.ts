import { useEffect, useState } from "react";

/* Hash router. "#/app/competitions/r-1?x=1" -> { path: ["app","competitions","r-1"], query: { x: "1" } }.
   The routes are listed in src/App.tsx. */

export type Route = { path: string[]; query: Record<string, string> };

function parse(hash: string): Route {
  if (!hash.startsWith("#/")) return { path: [], query: {} };
  const [p, q = ""] = hash.slice(2).split("?");
  const path = p.split("/").filter(Boolean).map(decodeURIComponent);
  const query = Object.fromEntries(new URLSearchParams(q));
  return { path, query };
}

/** addresses said "hackathons" until 30 Dec 2026; links in old messages and notifications still do */
function current(): Route {
  const old = window.location.hash, now = old.replace(/^#\/(app\/)?hackathons(?=[/?]|$)/, "#/$1competitions");
  if (now !== old) history.replaceState(history.state, "", window.location.pathname + window.location.search + now);
  return parse(now);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(current);
  useEffect(() => {
    const onHash = () => setRoute(current());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

export function go(hash: string) {
  if (window.location.hash === hash) return;
  window.location.hash = hash;
  window.scrollTo({ top: 0 });
}

/** current hash, used to send people back where they were after signing in */
export function here() {
  return window.location.hash || "#/";
}
