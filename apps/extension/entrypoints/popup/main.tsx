import { createRoot } from "react-dom/client";
import PopupSettings from "../../components/PopupSettings";
import { I18nProvider } from "../../lib/i18n";
import "../../styles/globals.css";

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(
    <I18nProvider>
      <PopupSettings />
    </I18nProvider>,
  );
}
