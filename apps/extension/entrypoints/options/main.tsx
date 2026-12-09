import { createRoot } from "react-dom/client";
import SettingsPage from "../../components/SettingsPage";
import "../../styles/globals.css";

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(<SettingsPage variant="options" />);
}
