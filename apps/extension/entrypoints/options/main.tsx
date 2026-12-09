import { createRoot } from "react-dom/client";
import SettingsPage from "../../components/SettingsPage";
import { I18nProvider } from "../../lib/i18n";
import "../../styles/globals.css";

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(
    <I18nProvider>
      <SettingsPage variant="options" />
    </I18nProvider>,
  );
}
