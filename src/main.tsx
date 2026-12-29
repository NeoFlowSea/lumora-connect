import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
// fonts ship with the site, no Google Fonts dependency
import "@fontsource-variable/golos-text/index.css";
import "@fontsource-variable/podkova/index.css";
import "./index.css";
import { applyTheme } from "./theme/theme";
import { startMiniApp } from "./lib/telegramApp";

applyTheme();

// Load every script of the fonts up front. Otherwise the Cyrillic files arrive only when someone
// switches to Russian, and for a moment the text shows in a fallback font with different widths.
if (document.fonts?.load) {
  const sample = "Aa Жж Oʻʼ 0";
  for (const f of ["400 16px 'Golos Text Variable'", "700 16px 'Podkova Variable'"]) document.fonts.load(f, sample).catch(() => {});
}

// inside Telegram (the bot's Mini App) sign in first, so the app opens already signed in
void startMiniApp().finally(() => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
