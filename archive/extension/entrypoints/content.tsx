import { resolvePlatform } from "@transcreate/core";
import { createRoot } from "react-dom/client";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import ContentApp from "../components/ContentApp";
import { I18nProvider } from "../lib/i18n";
import { InlineRewriteController } from "../lib/inline-controller";
// `?inline` makes Vite hand us the fully compiled Tailwind/global stylesheet as
// a string. We pass it to createShadowRootUi below, so WXT writes a <style>
// element directly inside the shadow root during mount. Nothing is fetched over
// the network at runtime, and nothing is injected into the host page's light DOM.
import contentStyles from "../styles/globals.css?inline";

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
  runAt: "document_idle",
  async main(ctx) {
    const platform = resolvePlatform(window.location.href);
    if (!platform) {
      return;
    }

    // The controller owns page-level focus/keydown listeners for the in-place
    // engine; React only renders its micro trigger and result bar.
    let controller: InlineRewriteController | null = null;

    const ui = await createShadowRootUi(ctx, {
      name: "transcreate-copilot",
      position: "overlay",
      alignment: "bottom-right",
      zIndex: 2_147_483_647,
      isolateEvents: true,
      // The shadow root owns every style the UI needs: Tailwind preflight,
      // theme variables and all component classes are in this string. The host
      // page can use any reset, font or CSS framework without leaking in.
      css: contentStyles,
      onMount(container, _shadow, shadowHost) {
        controller = new InlineRewriteController(platform, shadowHost);
        controller.start();
        const root = createRoot(container);
        root.render(
          <I18nProvider>
            <ContentApp platform={platform} controller={controller} shadowHost={shadowHost} />
          </I18nProvider>,
        );
        return root;
      },
      onRemove(root) {
        root?.unmount();
        controller?.destroy();
        controller = null;
      },
    });

    ui.mount();
  },
});
