import { Moon, Sun } from "lucide-react";
import { useLang } from "../i18n";
import { CAN_SWITCH, useMode } from "../theme/theme";

/* Light / dark switch for the header (src/theme/theme.ts). */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { t } = useLang();
  const [mode, setMode] = useMode();
  if (!CAN_SWITCH) return null;
  const dark = mode === "dark";
  const label = dark ? t("common.theme.toLight") : t("common.theme.toDark");
  return (
    <button
      type="button"
      onClick={() => setMode(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-mist transition-colors hover:bg-tint hover:text-ink ${className}`}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
