import { Component, type ErrorInfo, type ReactNode } from "react";
import { t } from "../i18n";

/* When a screen breaks while drawing, show what happened and a way out instead of a white page
   (owner, 10 Dec 2026: the admin teams page went white). The page key resets it on navigation. */

type State = { error: Error | null };

export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("screen error", error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-[60svh] place-items-center bg-paper p-6">
        <div className="w-full max-w-[460px] rounded-xl border border-line bg-surface p-6">
          <h1 className="text-[20px]">{t("common.crash.title")}</h1>
          <p className="mt-2 text-[14px] text-mist">{t("common.crash.text")}</p>
          <p className="mt-3 break-words rounded-md bg-tint px-3 py-2 font-mono text-[12px] text-mist">{this.state.error.message}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => window.location.reload()} className="inline-flex min-h-11 items-center rounded-lg bg-blue px-5 text-[15px] font-semibold text-white hover:bg-blue-deep">
              {t("common.crash.reload")}
            </button>
            <a href="#/" onClick={() => this.setState({ error: null })} className="inline-flex min-h-11 items-center rounded-lg border border-line px-5 text-[15px] font-semibold hover:bg-tint">
              {t("common.crash.home")}
            </a>
          </div>
        </div>
      </div>
    );
  }
}
