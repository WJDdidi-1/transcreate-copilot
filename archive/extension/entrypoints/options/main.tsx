import { createRoot } from "react-dom/client";
import SettingsPage from "../../components/SettingsPage";
import { I18nProvider } from "../../lib/i18n";
import "../../styles/globals.css";

// The options page is a normal document. Mark it so the stylesheet can paint
// the right surface, and stop Chrome restoring a previous scroll offset that
// left the header clipped above the top edge.
document.documentElement.dataset.surface = "options";
if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}
window.scrollTo(0, 0);

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(
    <I18nProvider>
      <SettingsPage variant="options" />
    </I18nProvider>,
  );
}
