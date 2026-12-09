import type {
  PlatformRule,
  TranscreateInput,
  TranscreateResponse,
  TranscreateTone,
  VibeCheckResponse,
} from "@transcreate/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import { copyText } from "../lib/clipboard";
import type { BridgePayload, DirectEngineId } from "../lib/engine-contract";
import { insertIntoFocusedEditable, trackFocus } from "../lib/insert";
import { describeError, sendBackground, type BackgroundError } from "../lib/messaging";
import { DEFAULT_SETTINGS, type PublicSettings } from "../lib/settings";

interface ContentAppProps {
  platform: PlatformRule;
  shadowHost: HTMLElement;
}

interface MarkerState {
  x: number;
  y: number;
  text: string;
}

interface VibeState {
  text: string;
  loading: boolean;
  data?: VibeCheckResponse;
  bridge?: BridgePayload;
  reason?: string;
  engine?: DirectEngineId | "bridge";
  error?: BackgroundError;
}

type Notice = { kind: "success" | "error"; message: string } | null;

const INITIAL_SETTINGS: PublicSettings = {
  mode: DEFAULT_SETTINGS.mode,
  baseUrl: DEFAULT_SETTINGS.baseUrl,
  model: DEFAULT_SETTINGS.model,
  ollamaBaseUrl: DEFAULT_SETTINGS.ollamaBaseUrl,
  ollamaModel: DEFAULT_SETTINGS.ollamaModel,
  webAiTarget: DEFAULT_SETTINGS.webAiTarget,
  nativeLang: DEFAULT_SETTINGS.nativeLang,
  personaBio: DEFAULT_SETTINGS.personaBio,
  hasApiKey: false,
};

const ENGINE_LABELS: Record<DirectEngineId, string> = {
  "browser-ai": "Chrome built-in AI",
  ollama: "Ollama",
  custom: "your API",
};

const TONES: { id: TranscreateTone; label: string }[] = [
  { id: "casual", label: "Casual" },
  { id: "technical", label: "Technical" },
  { id: "storytelling", label: "Storytelling" },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function vibeContext(data: VibeCheckResponse, text: string): string {
  const slang = data.slangAndSubtext
    .map((entry) => `${entry.term}: ${entry.meaning}${entry.nuance ? ` (${entry.nuance})` : ""}`)
    .join("; ");

  return [
    `Source post: "${text}"`,
    `Vibe: ${data.vibe}`,
    `Subtext: ${data.subtext}`,
    slang ? `Slang: ${slang}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export default function ContentApp({ platform, shadowHost }: ContentAppProps) {
  const [settings, setSettings] = useState<PublicSettings>(INITIAL_SETTINGS);
  const [settingsReady, setSettingsReady] = useState(false);
  const [marker, setMarker] = useState<MarkerState | null>(null);
  const [vibeState, setVibeState] = useState<VibeState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [tone, setTone] = useState<TranscreateTone>("casual");
  const [context, setContext] = useState("");
  const [result, setResult] = useState<TranscreateResponse | null>(null);
  const [bridge, setBridge] = useState<BridgePayload | null>(null);
  const [bridgeReason, setBridgeReason] = useState<string | null>(null);
  const [engine, setEngine] = useState<DirectEngineId | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<BackgroundError | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const copyTimer = useRef<number | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const refreshSettings = useCallback(async () => {
    const response = await sendBackground({ type: "settings:public" });
    if (response.ok) {
      setSettings(response.data);
    }
    setSettingsReady(true);
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  useEffect(() => {
    if (drawerOpen) {
      void refreshSettings();
    }
  }, [drawerOpen, refreshSettings]);

  useEffect(() => trackFocus(), []);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
      if (noticeTimer.current !== null) {
        window.clearTimeout(noticeTimer.current);
      }
    };
  }, []);

  // Capture text selections and show a lightweight vibe-check marker near them.
  useEffect(() => {
    function handleMouseUp(event: MouseEvent) {
      if (event.composedPath().includes(shadowHost)) {
        return;
      }

      window.setTimeout(() => {
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) {
          setMarker(null);
          return;
        }

        const text = selection.toString().trim();
        if (!text || text.length < 2 || text.length > 3_000) {
          setMarker(null);
          return;
        }

        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
          return;
        }

        setMarker({
          x: clamp(rect.left + rect.width / 2, 84, Math.max(84, window.innerWidth - 84)),
          y: Math.max(52, rect.top - 8),
          text,
        });
        setVibeState(null);
      }, 10);
    }

    function hideMarker() {
      setMarker(null);
      setVibeState(null);
    }

    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("scroll", hideMarker, true);
    window.addEventListener("resize", hideMarker);
    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("scroll", hideMarker, true);
      window.removeEventListener("resize", hideMarker);
    };
  }, [shadowHost]);

  // Alt+Shift+T works even when the manifest command is not bound by the browser.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === "t") {
        event.preventDefault();
        event.stopPropagation();
        setDrawerOpen((open) => !open);
      }
      if (event.key === "Escape") {
        setMarker(null);
        setVibeState(null);
      }
    }
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, []);

  useEffect(() => {
    const onMessage = (message: unknown) => {
      if (typeof message !== "object" || message === null || !("type" in message)) {
        return;
      }
      const type = (message as { type?: unknown }).type;
      if (type === "transcreate:toggle-drawer") {
        setDrawerOpen((open) => !open);
      } else if (type === "transcreate:open-drawer") {
        setDrawerOpen(true);
      }
    };

    browser.runtime.onMessage.addListener(onMessage);
    return () => browser.runtime.onMessage.removeListener(onMessage);
  }, []);

  async function openSettings() {
    const response = await sendBackground({ type: "ui:open-settings" });
    if (!response.ok) {
      try {
        await browser.runtime.openOptionsPage();
      } catch {
        // Nothing else we can do from the page; the popup still exposes settings.
      }
    }
  }

  function flashNotice(kind: "success" | "error", message: string) {
    setNotice({ kind, message });
    if (noticeTimer.current !== null) {
      window.clearTimeout(noticeTimer.current);
    }
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2_600);
  }

  async function handleCopy(text: string, key: string) {
    const copied = await copyText(text);
    if (copied) {
      setCopiedKey(key);
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
      copyTimer.current = window.setTimeout(() => setCopiedKey(null), 1_600);
    } else {
      flashNotice("error", "Clipboard is blocked on this page. Select the text and copy manually.");
    }
    return copied;
  }

  async function handleInsert(text: string, key: string) {
    if (insertIntoFocusedEditable(text)) {
      flashNotice("success", "Inserted into the focused field.");
      setCopiedKey(key);
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
      copyTimer.current = window.setTimeout(() => setCopiedKey(null), 1_600);
      return;
    }

    const copied = await handleCopy(text, key);
    flashNotice(
      copied ? "success" : "error",
      copied
        ? "No editable field was focused, so the variant was copied instead."
        : "No editable field was focused. Copy the variant manually.",
    );
  }

  function openBridgeWebAi(payload: BridgePayload) {
    // Open synchronously from the click so the popup is not blocked, then copy
    // the full prompt: providers without a prompt query need it pasted.
    window.open(payload.url, "_blank", "noopener,noreferrer");
    void handleCopy(payload.prompt, "bridge-prompt");
    flashNotice(
      "success",
      payload.includedInQuery
        ? `Opened ${payload.targetLabel} with the prompt prefilled. The full prompt is also copied.`
        : `Opened ${payload.targetLabel}. The full prompt is copied — paste it into the chat box.`,
    );
  }

  async function runVibeCheck(text: string) {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }

    setVibeState({ text: trimmed, loading: true });
    const response = await sendBackground({
      type: "llm:vibe",
      input: {
        foreignText: trimmed,
        targetPlatform: platform.id,
        nativeLang: settings.nativeLang || "English",
      },
    });

    if (!response.ok) {
      setVibeState({ text: trimmed, loading: false, error: response.error });
      return;
    }

    if (response.data.kind === "result") {
      setVibeState({
        text: trimmed,
        loading: false,
        data: response.data.data,
        engine: response.data.engine,
      });
      return;
    }

    setVibeState({
      text: trimmed,
      loading: false,
      bridge: response.data.bridge,
      reason: response.data.reason,
      engine: "bridge",
    });
  }

  function carryVibeIntoDrawer(data: VibeCheckResponse, text: string) {
    setContext(vibeContext(data, text));
    setMarker(null);
    setVibeState(null);
    window.getSelection()?.removeAllRanges();
    setDrawerOpen(true);
    window.setTimeout(() => textareaRef.current?.focus(), 120);
  }

  function currentInput(sourceText: string): TranscreateInput {
    return {
      sourceText,
      sourceLang: settings.nativeLang || "English",
      targetPlatform: platform.id,
      tone,
      personaBio: settings.personaBio || undefined,
      contextSnippet: context || undefined,
    };
  }

  async function generate() {
    const sourceText = draft.trim();
    if (!sourceText || generating) {
      return;
    }

    setGenerating(true);
    setError(null);
    setResult(null);
    setBridge(null);
    setBridgeReason(null);
    setEngine(null);
    setCopiedKey(null);

    const response = await sendBackground({
      type: "llm:transcreate",
      input: currentInput(sourceText),
    });
    setGenerating(false);

    if (!response.ok) {
      setError(response.error);
      return;
    }

    if (response.data.kind === "result") {
      setResult(response.data.data);
      setEngine(response.data.engine);
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 60);
      return;
    }

    setBridge(response.data.bridge);
    setBridgeReason(response.data.reason);
  }

  async function generateSuperPrompt() {
    const sourceText = draft.trim();
    if (!sourceText || generating) {
      return;
    }

    setGenerating(true);
    setError(null);
    setResult(null);
    setBridge(null);
    setBridgeReason(null);
    setEngine(null);

    const response = await sendBackground({
      type: "bridge:transcreate",
      input: currentInput(sourceText),
    });
    setGenerating(false);

    if (response.ok) {
      setBridge(response.data);
      setBridgeReason("Assembled locally from the platform rules and the anti-AI blacklist.");
    } else {
      setError(response.error);
    }
  }

  const vibePanelStyle = marker
    ? {
        left: clamp(marker.x - 165, 12, Math.max(12, window.innerWidth - 342)),
        top: clamp(marker.y + 14, 12, Math.max(12, window.innerHeight - 360)),
        width: 330,
      }
    : { right: 20, bottom: 88, width: 330 };

  return (
    <>
      {marker && !vibeState ? (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            void runVibeCheck(marker.text);
          }}
          style={{ left: marker.x, top: marker.y }}
          className="tc-marker fixed z-[2147483647] flex -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-full border border-cyan-300/30 bg-[#0a1220] px-3 py-1.5 text-[11px] font-semibold text-cyan-100 shadow-xl shadow-black/40 transition hover:border-cyan-200/60 hover:bg-[#101c31]"
          aria-label={`Decode the vibe of the selected ${platform.name} text`}
        >
          <span className="grid h-4 w-4 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-emerald-400 text-[10px] font-black text-[#06101c]">
            ✦
          </span>
          Decode vibe
        </button>
      ) : null}

      {vibeState ? (
        <div
          style={vibePanelStyle}
          role="dialog"
          aria-label="Vibe check result"
          className="tc-rise fixed z-[2147483647] flex max-h-[min(70vh,520px)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#080d17]/98 shadow-2xl shadow-black/60 backdrop-blur"
        >
          <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-cyan-300 to-emerald-400 text-[9px] font-black text-ink-950">
                TC
              </span>
              <div>
                <p className="text-[11px] font-semibold text-white">Vibe check</p>
                <p className="text-[10px] text-slate-500">
                  {platform.name} · decoded in {settings.nativeLang}
                  {vibeState.engine && vibeState.engine !== "bridge"
                    ? ` · ${ENGINE_LABELS[vibeState.engine]}`
                    : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setVibeState(null)}
              aria-label="Close vibe check"
              className="grid h-6 w-6 place-items-center rounded-md text-sm text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
            >
              ×
            </button>
          </header>

          <div className="tc-scroll space-y-3 overflow-y-auto px-3.5 py-3">
            {vibeState.loading ? (
              <div className="space-y-2.5 animate-pulse">
                <div className="h-3 w-20 rounded bg-white/10" />
                <div className="h-2.5 w-full rounded bg-white/5" />
                <div className="h-2.5 w-4/5 rounded bg-white/5" />
                <div className="mt-3 h-3 w-16 rounded bg-white/10" />
                <div className="h-2.5 w-11/12 rounded bg-white/5" />
              </div>
            ) : vibeState.error ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2.5 text-[11px] leading-relaxed text-rose-100"
              >
                <p className="font-semibold">Vibe check failed</p>
                <p className="mt-1 opacity-90">{describeError(vibeState.error)}</p>
                {vibeState.error.details ? (
                  <p className="mt-1 max-h-20 overflow-y-auto break-words opacity-60">
                    {vibeState.error.details}
                  </p>
                ) : null}
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void runVibeCheck(vibeState.text);
                    }}
                    className="rounded-lg bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white transition hover:bg-white/15"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void openSettings();
                    }}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10"
                  >
                    Open settings
                  </button>
                </div>
              </div>
            ) : vibeState.bridge ? (
              <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-cyan-50">
                <p className="font-semibold">No key needed — copy this prompt or open web AI</p>
                <p className="mt-1 text-cyan-100/75">
                  The vibe-check brief is assembled locally with the {platform.name} culture rules,
                  blacklist, and reply limits. Open {vibeState.bridge.targetLabel}, then paste it.
                </p>
                {vibeState.reason ? (
                  <p className="mt-1 text-[10px] text-cyan-100/50">{vibeState.reason}</p>
                ) : null}
                {!vibeState.bridge.includedInQuery ? (
                  <p className="mt-1 text-[10px] text-cyan-100/50">
                    The full prompt is copied to your clipboard; paste it into the chat box.
                  </p>
                ) : null}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopy(vibeState.bridge!.prompt, "bridge-prompt");
                    }}
                    className="rounded-lg bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white transition hover:bg-white/15"
                  >
                    {copiedKey === "bridge-prompt" ? "Copied" : "Copy super prompt"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openBridgeWebAi(vibeState.bridge!)}
                    className="rounded-lg bg-gradient-to-r from-cyan-300 to-emerald-400 px-2.5 py-1 text-[10px] font-semibold text-ink-950 transition hover:brightness-110"
                  >
                    Open {vibeState.bridge.targetLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void openSettings();
                    }}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10"
                  >
                    Settings
                  </button>
                </div>
              </div>
            ) : vibeState.data ? (
              <>
                <section>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                    Vibe
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-200">
                    {vibeState.data.vibe}
                  </p>
                </section>
                <section>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                    Subtext
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">
                    {vibeState.data.subtext}
                  </p>
                </section>
                {vibeState.data.slangAndSubtext.length > 0 ? (
                  <section>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                      Slang &amp; subtext
                    </p>
                    <ul className="mt-1.5 space-y-1.5">
                      {vibeState.data.slangAndSubtext.map((entry) => (
                        <li key={entry.term} className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                          <span className="font-mono text-[10.5px] text-cyan-200">{entry.term}</span>
                          <span className="text-[10.5px] text-slate-400"> — {entry.meaning}</span>
                          {entry.nuance ? (
                            <p className="mt-0.5 text-[10px] text-slate-500">{entry.nuance}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                <section>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                    Reply angles
                  </p>
                  <ul className="mt-1.5 space-y-2">
                    {vibeState.data.replyAngles.map((angle, index) => {
                      const key = `vibe-${index}`;
                      return (
                        <li
                          key={`${angle.label}-${index}`}
                          className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                              {angle.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void handleCopy(angle.text, key);
                              }}
                              className="rounded-md px-1.5 py-0.5 text-[9.5px] font-medium text-slate-400 transition hover:bg-white/10 hover:text-cyan-200"
                            >
                              {copiedKey === key ? "Copied" : "Copy"}
                            </button>
                          </div>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-200">
                            {angle.text}
                          </p>
                          <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                            {angle.whyItWorks}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </>
            ) : null}
          </div>

          {vibeState.data ? (
            <footer className="border-t border-white/10 bg-white/[0.02] px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => carryVibeIntoDrawer(vibeState.data!, vibeState.text)}
                className="w-full rounded-lg bg-gradient-to-r from-cyan-300 to-emerald-400 px-3 py-2 text-[11px] font-semibold text-ink-950 transition hover:brightness-110"
              >
                Use as context in TransCreate →
              </button>
            </footer>
          ) : null}
        </div>
      ) : null}

      {!drawerOpen ? (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          title={`Open TransCreate for ${platform.name} (Alt+Shift+T)`}
          className="fixed bottom-5 right-5 z-[2147483647] flex items-center gap-2 rounded-full border border-cyan-300/30 bg-[#080d17]/95 py-1.5 pl-1.5 pr-3.5 text-[11px] font-semibold text-slate-100 shadow-2xl shadow-black/50 backdrop-blur transition hover:border-cyan-200/50 hover:bg-[#0d1728]"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-emerald-400 text-[10px] font-black text-ink-950">
            TC
          </span>
          TransCreate
        </button>
      ) : (
        <div
          role="dialog"
          aria-label={`TransCreate for ${platform.name}`}
          className="tc-rise fixed bottom-5 right-5 z-[2147483647] flex max-h-[82vh] w-[400px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#080d17]/98 shadow-2xl shadow-black/70 backdrop-blur"
        >
          <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-cyan-300 to-emerald-400 text-[10px] font-black text-ink-950">
                TC
              </span>
              <div>
                <p className="text-[12px] font-semibold tracking-tight text-white">TransCreate</p>
                <p className="text-[9.5px] uppercase tracking-[0.14em] text-slate-500">
                  {platform.name} tuned
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  void openSettings();
                }}
                title="Open settings"
                aria-label="Open settings"
                className="grid h-7 w-7 place-items-center rounded-md text-[13px] text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
              >
                ⚙
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                title="Collapse drawer"
                aria-label="Collapse drawer"
                className="grid h-7 w-7 place-items-center rounded-md text-[15px] text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
              >
                –
              </button>
            </div>
          </header>

          <div className="tc-scroll flex-1 space-y-3.5 overflow-y-auto px-3.5 py-3.5">
            {!settingsReady ? (
              <div className="flex items-center gap-2 py-6 text-[11px] text-slate-400">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
                Loading your settings…
              </div>
            ) : (
              <>
                {context ? (
                  <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.06] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-cyan-300/80">
                        Decoded context attached
                      </p>
                      <button
                        type="button"
                        onClick={() => setContext("")}
                        className="text-[9.5px] font-medium text-slate-500 transition hover:text-slate-300"
                      >
                        Remove
                      </button>
                    </div>
                    <p className="tc-scroll mt-1 max-h-20 overflow-y-auto whitespace-pre-wrap text-[10.5px] leading-relaxed text-slate-400">
                      {context}
                    </p>
                  </div>
                ) : null}

                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void generate();
                  }}
                  className="space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="tc-draft"
                      className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500"
                    >
                      Your {settings.nativeLang || "native-language"} draft
                    </label>
                    <span className="text-[9.5px] text-slate-600">{draft.length} chars</span>
                  </div>
                  <textarea
                    id="tc-draft"
                    ref={textareaRef}
                    rows={5}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                        event.preventDefault();
                        void generate();
                      }
                    }}
                    placeholder={`Paste what you want to say in ${settings.nativeLang || "your language"}. We will keep the intent and rebuild the delivery for ${platform.name}.`}
                    className="tc-scroll w-full resize-y rounded-xl border border-white/10 bg-ink-900 px-3 py-2.5 text-[12px] leading-relaxed text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/10"
                  />

                  <div>
                    <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                      Tone
                    </p>
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
                      {TONES.map((option) => {
                        const active = tone === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setTone(option.id)}
                            className={`rounded-lg px-2 py-1.5 text-[10.5px] font-medium transition ${
                              active
                                ? "bg-white/10 text-white shadow-sm ring-1 ring-white/10"
                                : "text-slate-500 hover:text-slate-300"
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={generating || !draft.trim()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-400 px-3 py-2.5 text-[12px] font-semibold text-ink-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {generating ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
                    ) : null}
                    {generating ? `Transcreating for ${platform.name}…` : "Generate 3 variants"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void generateSuperPrompt();
                    }}
                    disabled={generating || !draft.trim()}
                    className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.08] hover:text-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Generate key-free super prompt / open web AI
                  </button>
                  <p className="text-center text-[9.5px] text-slate-600">
                    ⌘/Ctrl + Enter to generate · Alt+Shift+T to toggle
                  </p>
                </form>

                {bridge ? (
                  <section className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-cyan-50">
                    <p className="font-semibold">
                      No key needed — copy this prompt or open web AI
                    </p>
                    <p className="mt-1 text-cyan-100/75">
                      The full transcreation brief is assembled locally with {platform.name} culture,
                      the anti-AI blacklist, tone, length limits, and the JSON contract. Open{" "}
                      {bridge.targetLabel}, then paste it.
                    </p>
                    {bridgeReason ? (
                      <p className="mt-1 text-[10px] text-cyan-100/50">{bridgeReason}</p>
                    ) : null}
                    {!bridge.includedInQuery ? (
                      <p className="mt-1 text-[10px] text-cyan-100/50">
                        The full prompt is copied to your clipboard; paste it into the chat box.
                      </p>
                    ) : null}
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void handleCopy(bridge.prompt, "bridge-prompt");
                        }}
                        className="rounded-lg bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white transition hover:bg-white/15"
                      >
                        {copiedKey === "bridge-prompt" ? "Copied" : "Copy super prompt"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openBridgeWebAi(bridge)}
                        className="rounded-lg bg-gradient-to-r from-cyan-300 to-emerald-400 px-2.5 py-1 text-[10px] font-semibold text-ink-950 transition hover:brightness-110"
                      >
                        Open {bridge.targetLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void generate();
                        }}
                        disabled={generating || !draft.trim()}
                        className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10 disabled:opacity-40"
                      >
                        Retry
                      </button>
                    </div>
                  </section>
                ) : null}

                {error ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2.5 text-[11px] leading-relaxed text-rose-100"
                  >
                    <p className="font-semibold">Transcreation failed</p>
                    <p className="mt-1 opacity-90">{describeError(error)}</p>
                    {error.details ? (
                      <p className="mt-1 max-h-24 overflow-y-auto break-words text-[10px] opacity-60">
                        {error.details}
                      </p>
                    ) : null}
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void generate();
                        }}
                        disabled={!draft.trim()}
                        className="rounded-lg bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white transition hover:bg-white/15 disabled:opacity-40"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void openSettings();
                        }}
                        className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10"
                      >
                        Open settings
                      </button>
                    </div>
                  </div>
                ) : null}

                {generating ? (
                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center gap-2 text-[10.5px] text-slate-400">
                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
                      Reading {platform.name} culture and rewriting three angles…
                    </div>
                    <div className="h-2.5 w-full animate-pulse rounded bg-white/10" />
                    <div className="h-2.5 w-11/12 animate-pulse rounded bg-white/5" />
                    <div className="h-2.5 w-3/4 animate-pulse rounded bg-white/5" />
                  </div>
                ) : null}

                {result ? (
                  <div ref={resultsRef} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        3 variants
                      </p>
                      <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] text-slate-400">
                        {platform.name}
                        {engine ? ` · ${ENGINE_LABELS[engine]}` : ""}
                      </span>
                    </div>

                    {result.variants.map((variant, index) => {
                      const key = `variant-${index}`;
                      return (
                        <article
                          key={`${variant.label}-${index}`}
                          className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-cyan-300/70">
                              {variant.label}
                            </span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  void handleCopy(variant.text, key);
                                }}
                                className="rounded-md px-1.5 py-0.5 text-[9.5px] font-medium text-slate-400 transition hover:bg-white/10 hover:text-cyan-200"
                              >
                                {copiedKey === key ? "Copied" : "Copy"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void handleInsert(variant.text, `${key}-insert`);
                                }}
                                className="rounded-md px-1.5 py-0.5 text-[9.5px] font-medium text-slate-400 transition hover:bg-white/10 hover:text-emerald-200"
                              >
                                Insert
                              </button>
                            </div>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap text-[12px] leading-relaxed text-slate-100">
                            {variant.text}
                          </p>
                          <p className="mt-2 border-t border-white/5 pt-1.5 text-[10px] leading-relaxed text-slate-500">
                            <span className="font-medium text-slate-400">Why it works: </span>
                            {variant.whyItWorks}
                          </p>
                        </article>
                      );
                    })}

                    <section className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2.5">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-amber-300/90">
                        Cultural warnings
                      </p>
                      {result.culturalWarnings.length > 0 ? (
                        <ul className="mt-1.5 space-y-1.5">
                          {result.culturalWarnings.map((warning, index) => (
                            <li
                              key={`${warning}-${index}`}
                              className="flex gap-1.5 text-[10.5px] leading-relaxed text-amber-100/80"
                            >
                              <span className="text-amber-300/70">!</span>
                              <span>{warning}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-[10.5px] text-amber-100/60">
                          No specific cultural landmines detected in this draft.
                        </p>
                      )}
                    </section>

                    <section className="rounded-xl border border-rose-400/20 bg-rose-400/[0.05] px-3 py-2.5">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-rose-300/90">
                        Blocked / replaced AI clichés
                      </p>
                      {result.detectedAiCliches.length > 0 ? (
                        <ul className="mt-1.5 space-y-1.5">
                          {result.detectedAiCliches.map((cliche, index) => (
                            <li
                              key={`${cliche.phrase}-${index}`}
                              className="text-[10.5px] leading-relaxed text-rose-100/75"
                            >
                              <span className="font-mono text-[10px] text-rose-200">
                                {cliche.phrase}
                              </span>{" "}
                              — {cliche.explanation}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-[10.5px] text-rose-100/60">
                          No AI clichés detected in this draft.
                        </p>
                      )}
                    </section>
                  </div>
                ) : null}
              </>
            )}

            {notice ? (
              <div
                role="status"
                className={`rounded-lg border px-2.5 py-1.5 text-[10px] ${
                  notice.kind === "success"
                    ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200"
                    : "border-rose-400/25 bg-rose-400/10 text-rose-200"
                }`}
              >
                {notice.message}
              </div>
            ) : null}
          </div>

          <footer className="flex items-center justify-between border-t border-white/10 bg-white/[0.02] px-3.5 py-2 text-[9px] text-slate-600">
            <span>Zero-key first · key optional</span>
            <span>Alt+Shift+T</span>
          </footer>
        </div>
      )}
    </>
  );
}
