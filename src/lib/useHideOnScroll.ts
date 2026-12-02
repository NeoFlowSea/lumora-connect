import { useEffect, useState } from "react";

/* The header slides away while the page scrolls down and comes back on any scroll up, like on
   tinder.com. Near the top of the page it always shows. Used by the site, app and admin headers. */
export function useHideOnScroll(paused = false, top = 72): boolean {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (paused) {
      setHidden(false);
      return;
    }
    // React skips the update when the value does not change, so this stays cheap on every scroll event
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const moved = y - last;
      if (y < top) setHidden(false);
      else if (moved > 4) setHidden(true);
      else if (moved < -2) setHidden(false);
      last = y;
    };
    // keyboard users: a focused link or button in the header brings it back
    const onFocus = (e: FocusEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("header")) setHidden(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("focusin", onFocus);
    };
  }, [paused, top]);

  return hidden;
}

/** classes for a fixed header that hides with useHideOnScroll */
export const hideCls = (hidden: boolean) => `transition-transform duration-300 ease-out ${hidden ? "-translate-y-full" : "translate-y-0"}`;
