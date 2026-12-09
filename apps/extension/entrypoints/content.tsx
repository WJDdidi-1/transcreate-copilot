import { resolvePlatform } from "@transcreate/core";
import { createRoot } from "react-dom/client";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import ContentApp from "../components/ContentApp";
import "../styles/globals.css";

export default defineContentScript({
  // Intentionally limited to the four supported communities. The extension does
  // not run on any other site, even though the background worker can reach
  // arbitrary HTTPS endpoints for BYOK API calls.
  matches: [
    "*://*.reddit.com/*",
    "*://*.x.com/*",
    "*://*.twitter.com/*",
    "*://*.producthunt.com/*",
  ],
  cssInjectionMode: "ui",
  runAt: "document_idle",
  async main(ctx) {
    const platform = resolvePlatform(window.location.href);
    if (!platform) {
      return;
    }

    const ui = await createShadowRootUi(ctx, {
      name: "transcreate-copilot",
      position: "overlay",
      alignment: "bottom-right",
      zIndex: 2_147_483_647,
      isolateEvents: true,
      onMount(container, _shadow, shadowHost) {
        const root = createRoot(container);
        root.render(<ContentApp platform={platform} shadowHost={shadowHost} />);
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });

    ui.mount();
  },
});
