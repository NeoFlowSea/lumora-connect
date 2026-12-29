import { useEffect, type ReactNode } from "react";
import { currentUser } from "../api";
import { go } from "../lib/router";
import { Footer, Header } from "../site/Site";

/* Plain pages with the site header and footer: legal texts, the judge link, the project form, 404. */
export function PublicFrame({ children }: { children: ReactNode; bare?: boolean }) {
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="flex min-h-[100svh] flex-col bg-paper">
      <Header />
      <main className="flex-1 pt-[104px] lg:pt-[76px]">{children}</main>
      <Footer />
    </div>
  );
}

export function openApp() {
  const u = currentUser();
  go(!u ? "#/login" : u.kind === "admin" ? "#/admin" : "#/app/hackathons");
}
