import { render } from "preact";
import "./styles/tokens.css";
import "./styles/themes.css";
import "./styles/app.css";
import { App, startPrefs } from "./App";
import { initI18n } from "./i18n";
import { startRouter } from "./router";
import { startUpdates } from "./update";

startPrefs(); // theme before anything paints
startRouter();

const root = document.getElementById("app");
if (root) {
  // Load the active language first so the page never flashes English.
  void initI18n().then(() => {
    // `?demo`: every situation of the game, playable without a server.
    if (new URLSearchParams(location.search).has("demo")) {
      void import("./demo/Demo").then(({ Demo }) => render(<Demo />, root));
      return;
    }
    render(<App />, root);
    startUpdates();
  });
}
