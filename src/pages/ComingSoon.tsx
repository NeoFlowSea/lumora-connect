import { useLang } from "../i18n";
import { btn } from "../components/ui";
import { wrap } from "../landing/parts";
import { PublicFrame } from "./PublicFrame";

/* What everyone except super admins sees on Lumora Connect pages until it opens (src/lib/access.ts). */
export function ComingSoon() {
  const { t } = useLang();
  return (
    <PublicFrame bare>
      <section className={`${wrap} grid min-h-[60svh] content-center gap-5 py-20`}>
        <p className="text-[15px] font-semibold text-sky">Lumora Connect</p>
        <h1 className="max-w-[18ch] text-balance text-[clamp(30px,5vw,54px)] leading-[1.08]">{t("common.soon.title")}</h1>
        <p className="max-w-[58ch] text-[17px] leading-relaxed text-mist">{t("common.soon.text")}</p>
        <div className="mt-2 flex flex-wrap gap-3">
          <a href="#/hackathons" className={btn.primary}>
            {t("common.soon.cta")}
          </a>
          <a href="#/" className={btn.ghost}>
            {t("common.soon.home")}
          </a>
        </div>
      </section>
    </PublicFrame>
  );
}
