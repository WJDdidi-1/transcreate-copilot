import { createRoot } from "react-dom/client";
import PopupSettings from "../../components/PopupSettings";
import "../../styles/globals.css";

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(<PopupSettings />);
}
