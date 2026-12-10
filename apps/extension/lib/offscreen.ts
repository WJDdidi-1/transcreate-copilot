import { browser } from "wxt/browser";

/**
 * The offscreen document hosts the ONNX runtime because a Manifest V3 service
 * worker has neither a DOM nor WebGPU. It is created lazily and kept alive by
 * Chrome; the model itself is only imported on the first request.
 */

interface OffscreenApi {
  hasDocument?: () => Promise<boolean>;
  createDocument: (options: {
    url: string;
    reasons: string[];
    justification: string;
  }) => Promise<void>;
  closeDocument?: () => Promise<void>;
}

interface ChromeLike {
  offscreen?: OffscreenApi;
}

export type OffscreenResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: { message: string; code?: "garbled" | "unknown" } };

function offscreenApi(): OffscreenApi | undefined {
  const fromBrowser = (browser as unknown as { offscreen?: OffscreenApi }).offscreen;
  if (fromBrowser) {
    return fromBrowser;
  }
  return (globalThis as unknown as { chrome?: ChromeLike }).chrome?.offscreen;
}

const OFFSCREEN_PATH = "offscreen.html";
let creating: Promise<boolean> | null = null;

async function hasDocument(api: OffscreenApi): Promise<boolean> {
  if (typeof api.hasDocument !== "function") {
    return false;
  }
  try {
    return await api.hasDocument();
  } catch {
    return false;
  }
}

/** Create the offscreen document once; returns false when the API is absent. */
export async function ensureOffscreenDocument(): Promise<boolean> {
  const api = offscreenApi();
  if (!api) {
    return false;
  }
  if (await hasDocument(api)) {
    return true;
  }
  if (!creating) {
    creating = (async () => {
      try {
        await api.createDocument({
          url: (browser.runtime.getURL as (path: string) => string)(OFFSCREEN_PATH),
          reasons: ["WORKERS"],
          justification:
            "Runs the local ONNX transcreation model with WebGPU/WASM, which the background service worker cannot host.",
        });
        return true;
      } catch (error) {
        // A concurrent caller may have created it between hasDocument() and
        // createDocument(); that error is not a real failure.
        if (await hasDocument(api)) {
          return true;
        }
        console.warn("TransCreate: could not create the offscreen document", error);
        return false;
      } finally {
        creating = null;
      }
    })();
  }
  return creating;
}

/** Send one request to the offscreen document and unwrap its typed reply. */
export async function sendToOffscreen<T>(
  message: Record<string, unknown>,
): Promise<OffscreenResponse<T>> {
  const ready = await ensureOffscreenDocument();
  if (!ready) {
    return {
      ok: false,
      error: {
        message:
          "The offscreen document is not available in this browser, so the local model cannot run.",
      },
    };
  }

  try {
    // A freshly created offscreen document needs a moment to register its
    // listener, so an unanswered first message is retried once instead of
    // reporting the backend as unsupported on the very first settings open.
    let lastMessage = "The offscreen document did not answer.";
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = (await browser.runtime.sendMessage({
          ...message,
          target: "offscreen",
        })) as OffscreenResponse<T> | undefined;
        if (response) {
          return response;
        }
      } catch (error) {
        lastMessage =
          error instanceof Error ? error.message : String(error);
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
    return { ok: false, error: { message: lastMessage } };
  } catch (error) {
    return {
      ok: false,
      error: { message: error instanceof Error ? error.message : String(error) },
    };
  }
}

/** Synchronous feature check: never creates the document. */
export function isOffscreenSupported(): boolean {
  return offscreenApi() !== undefined;
}
