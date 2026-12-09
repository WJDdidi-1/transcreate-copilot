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
import { SuperPromptCard } from "./SuperPromptCard";

interface ContentAppProps {
  platform: PlatformRule;
  shadowHost: HTMLElement;
}

interface MarkerState {
  /** Viewport x of the selection's right edge. */
  x: number;
  /** Viewport y of the selection's top edge. */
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

const ENGINE_LABELS: Record<DirectEngineId | "bridge", string> = {
  "browser-ai": "Chrome built-in AI",
  ollama: "Ollama",
  custom: "your API",
  bridge: "zero-key bridge",
};

const TONES: { id: TranscreateTone; label: string; hint: string }[] = [
  { id: "casual", label: "Casual", hint: "自然口语" },
  { id: "technical", label: "Technical", hint: "硬核技术" },
  { id: "storytelling", label: "Storytelling", hint: "故事复盘" },
];

interface PlatformMode {
  badge: string;
  note: string;
}

function platformMode(platform: PlatformRule): PlatformMode {
  switch (platform.id) {
    case "reddit":
      return {
        badge: "Reddit community mode · anti-hard-sell on",
        note: "9:1 culture · no launch voice",
      };
    case "x":
      return {
        badge: "X post mode",
        note: "hook-first · no threadjacking",
      };
    case "producthunt":
      return {
        badge: "Product Hunt mode · maker voice",
        note: "first-comment ready · no launch spam",
      };
    default:
      return { badge: `${platform.name} mode`, note: "community-native writing" };
  }
}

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

/** A short, human-readable "what changed" label for a variant card. */
function changeSummary(whyItWorks: string): string {
  const firstSentence = whyItWorks.split(/(?<=[.!?])\s+/)[0]?.trim() ?? whyItWorks.trim();
  if (firstSentence.length <= 58) {
    return firstSentence;
  }
  return `${firstSentence.slice(0, 55).trimEnd()}…`;
}

type Temperature = { label: string; level: 1 | 2 | 3 };

/** Map the model's prose vibe onto the three-step temperature meter. */
function readTemperature(vibe: string): Temperature {
  const text = vibe.toLowerCase();
  if (
    /(heated|hostile|angry|tense|frustrat|aggressive|toxic|defensive|snark|polarized|outrage|annoyed)/.test(
      text,
    )
  ) {
    return { label: "Heated", level: 3 };
  }
  if (
    /(warm|friendly|enthusiastic|excited|supportive|playful|curious|hopeful|generous|kind|joking)/.test(
      text,
    )
  ) {
    return { label: "Warm", level: 2 };
  }
  if (/(cool|neutral|flat|detached|dry|mixed|lukewarm|calm|measured|reserved)/.test(text)) {
    return { label: "Cool", level: 1 };
  }
  return { label: "Neutral", level: 1 };
}

/** True for things a click would activate, used to keep the launcher clear. */
function isInteractiveElement(element: Element | null): boolean {
  if (!element || !(element instanceof HTMLElement)) {
    return false;
  }
  if (element.isContentEditable) {
    return true;
  }
  if (["BUTTON", "A", "INPUT", "TEXTAREA", "SELECT", "LABEL", "SUMMARY"].includes(element.tagName)) {
    return true;
  }
  return (
    element.closest(
      "button, a, input, textarea, select, summary, [role='button'], [role='link'], [role='menuitem']",
    ) !== null
  );
}

function TemperatureMeter({ temperature }: { temperature: Temperature }) {
  const filled =
    temperature.level === 3
      ? "bg-gradient-to-t from-amber-400 to-rose-400"
      : temperature.level === 2
        ? "bg-gradient-to-t from-cyan-400 to-amber-300"
        : "bg-gradient-to-t from-cyan-400 to-cyan-200";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex items-end gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((step) => (
          <span
            key={step}
            className={`w-1 rounded-full ${step <= temperature.level ? filled : "bg-white/12"}`}
            style={{ height: `${3 + step * 2.5}px` }}
          />
        ))}
      </span>
      <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
        {temperature.label}
      </span>
    </span>
  );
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
  const [composerFocused, setComposerFocused] = useState(false);
  const [launcherLift, setLauncherLift] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const copyTimer = useRef<number | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const mode = platformMode(platform);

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

  // Capture text selections and show a compact "read the vibe" capsule at the
  // selection's top-right, matching where readers naturally look.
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
          x: clamp(rect.right, 36, Math.max(36, window.innerWidth - 12)),
          y: Math.max(52, rect.top - 6),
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

  // Shrink the launcher to an icon while the user is writing in the host page,
  // so the pill never sits on top of a composer's send / reply controls.
  useEffect(() => {
    function isPageEditable(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement) || target === shadowHost) {
        return false;
      }
      if (target instanceof HTMLTextAreaElement) {
        return true;
      }
      if (target instanceof HTMLInputElement) {
        return ["text", "search", "url", "email", "tel", ""].includes(
          target.type.toLowerCase(),
        );
      }
      return target.isContentEditable;
    }

    function handleFocusIn(event: FocusEvent) {
      if (event.composedPath().includes(shadowHost)) {
        return;
      }
      setComposerFocused(isPageEditable(event.target));
    }

    function handleFocusOut() {
      window.setTimeout(() => {
        const active = document.activeElement;
        setComposerFocused(active !== shadowHost && isPageEditable(active));
      }, 0);
    }

    document.addEventListener("focusin", handleFocusIn, true);
    document.addEventListener("focusout", handleFocusOut, true);
    return () => {
      document.removeEventListener("focusin", handleFocusIn, true);
      document.removeEventListener("focusout", handleFocusOut, true);
    };
  }, [shadowHost]);

  // Lift the launcher a little when a page control (reply, send, like, chat
  // bubble) sits underneath it. It is still bottom-right, just clear of actions.
  useEffect(() => {
    if (drawerOpen) {
      setLauncherLift(0);
      return;
    }

    let frame = 0;
    const measure = () => {
      frame = 0;
      const launcher = launcherRef.current;
      if (!launcher) {
        return;
      }
      const rect = launcher.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        return;
      }
      const probes: [number, number][] = [
        [rect.left + rect.width / 2, rect.top + rect.height / 2],
        [rect.right - 8, rect.bottom - 8],
        [rect.left + 8, rect.bottom - 8],
      ];
      const blocked = probes.some(([x, y]) =>
        document
          .elementsFromPoint(x, y)
          .some((node) => !shadowHost.contains(node) && isInteractiveElement(node)),
      );
      setLauncherLift((current) => (current === (blocked ? 64 : 0) ? current : blocked ? 64 : 0));
    };
    const schedule = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(measure);
      }
    };

    schedule();
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
      }
      document.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [drawerOpen, composerFocused, shadowHost]);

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

  function carryReplyIntoDrawer(reply: string, data: VibeCheckResponse, text: string) {
    setDraft(reply);
    setContext(vibeContext(data, text));
    setMarker(null);
    setVibeState(null);
    window.getSelection()?.removeAllRanges();
    setDrawerOpen(true);
    flashNotice("success", "Reply angle loaded into the draft. Edit it before posting.");
    window.setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(reply.length, reply.length);
    }, 140);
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
        left: clamp(marker.x - 340, 12, Math.max(12, window.innerWidth - 352)),
        top: clamp(marker.y + 14, 12, Math.max(12, window.innerHeight - 380)),
        width: 340,
      }
    : { right: 20, bottom: 88, width: 340 };

  const temperature = vibeState?.data ? readTemperature(vibeState.data.vibe) : null;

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
          className="tc-marker fixed z-[2147483647] flex items-center gap-1.5 rounded-full border border-cyan-200/40 bg-[#080f1c]/95 px-2.5 py-1.5 text-[10.5px] font-semibold text-cyan-50 shadow-[0_10px_30px_-8px_rgba(8,145,178,0.55)] backdrop-blur-md transition hover:border-cyan-100/70 hover:bg-[#0d1a2d]"
          aria-label={`Read the vibe of the selected ${platform.name} text`}
        >
          <span className="text-[11px] leading-none">✨</span>
          Read the vibe
        </button>
      ) : null}

      {vibeState ? (
        <div
          style={vibePanelStyle}
          role="dialog"
          aria-label="Vibe check result"
          className="tc-rise fixed z-[2147483647] flex max-h-[min(68vh,500px)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#080d17]/97 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-cyan-300 to-emerald-400 text-[8.5px] font-black text-ink-950">
                TC
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold leading-tight text-white">Vibe check</p>
                <p className="truncate text-[9px] text-slate-500">
                  {platform.name} · {settings.nativeLang}
                  {vibeState.engine ? ` · ${ENGINE_LABELS[vibeState.engine]}` : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setVibeState(null);
                setMarker(null);
              }}
              aria-label="Close vibe check"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-sm text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
            >
              ×
            </button>
          </header>

          <div className="tc-scroll space-y-2.5 overflow-y-auto px-3 py-3">
            {vibeState.loading ? (
              <div className="space-y-2.5 animate-pulse py-1">
                <div className="h-3 w-24 rounded bg-white/10" />
                <div className="h-2.5 w-full rounded bg-white/5" />
                <div className="h-2.5 w-4/5 rounded bg-white/5" />
                <div className="mt-3 h-3 w-20 rounded bg-white/10" />
                <div className="h-9 w-full rounded-lg bg-white/5" />
                <div className="h-9 w-full rounded-lg bg-white/5" />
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
                    Settings
                  </button>
                </div>
              </div>
            ) : vibeState.bridge ? (
              <SuperPromptCard
                size="panel"
                prompt={vibeState.bridge.prompt}
                targetId={vibeState.bridge.targetId}
                targetLabel={vibeState.bridge.targetLabel}
                includedInQuery={vibeState.bridge.includedInQuery}
                reason={vibeState.reason ?? "The vibe brief is assembled locally with the community rules."}
                copied={copiedKey === "bridge-prompt"}
                onCopy={() => {
                  void handleCopy(vibeState.bridge!.prompt, "bridge-prompt");
                }}
                onCopyAndOpen={() => openBridgeWebAi(vibeState.bridge!)}
                onOpenSettings={() => {
                  void openSettings();
                }}
              />
            ) : vibeState.data && temperature ? (
              <>
                <section className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[8.5px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                      Vibe &amp; temperature
                    </p>
                    <TemperatureMeter temperature={temperature} />
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-100">
                    {vibeState.data.vibe}
                  </p>
                  <p className="mt-1.5 border-t border-white/[0.06] pt-1.5 text-[10.5px] leading-relaxed text-slate-400">
                    <span className="font-medium text-slate-300">Between the lines: </span>
                    {vibeState.data.subtext}
                  </p>
                </section>

                <section>
                  <p className="px-0.5 text-[8.5px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                    Slang decoded
                  </p>
                  {vibeState.data.slangAndSubtext.length > 0 ? (
                    <ul className="mt-1.5 space-y-1.5">
                      {vibeState.data.slangAndSubtext.map((entry) => (
                        <li
                          key={entry.term}
                          className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5"
                        >
                          <span className="font-mono text-[10.5px] text-cyan-200">{entry.term}</span>
                          <span className="text-[10.5px] text-slate-400"> — {entry.meaning}</span>
                          {entry.nuance ? (
                            <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500">
                              {entry.nuance}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5 text-[10.5px] text-slate-500">
                      No slang needed decoding in this post.
                    </p>
                  )}
                </section>

                <section>
                  <div className="flex items-center justify-between px-0.5">
                    <p className="text-[8.5px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                      Reply angles
                    </p>
                    <span className="text-[8.5px] text-slate-600">click to use</span>
                  </div>
                  <ul className="mt-1.5 space-y-1.5">
                    {vibeState.data.replyAngles.map((angle, index) => (
                      <li key={`${angle.label}-${index}`}>
                        <button
                          type="button"
                          onClick={() => carryReplyIntoDrawer(angle.text, vibeState.data!, vibeState.text)}
                          className="group w-full rounded-xl border border-white/[0.08] bg-white/[0.025] px-2.5 py-2 text-left transition hover:border-cyan-300/30 hover:bg-cyan-300/[0.05]"
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 group-hover:text-cyan-300/80">
                              {angle.label}
                            </span>
                            <span className="text-[9px] text-slate-600 transition group-hover:text-cyan-300">
                              use →
                            </span>
                          </span>
                          <span className="mt-1 block text-[11.5px] leading-relaxed text-slate-100">
                            {angle.text}
                          </span>
                          <span className="mt-1 block text-[9.5px] leading-relaxed text-slate-500">
                            {angle.whyItWorks}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>

                <button
                  type="button"
                  onClick={() => carryVibeIntoDrawer(vibeState.data!, vibeState.text)}
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[10.5px] font-medium text-slate-300 transition hover:bg-white/[0.08] hover:text-cyan-200"
                >
                  Open full drawer with this context →
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {!drawerOpen ? (
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setDrawerOpen(true)}
          title={`Open TransCreate for ${platform.name} (Alt+Shift+T)`}
          aria-label={`Open TransCreate for ${platform.name}`}
          style={{ bottom: 20 + launcherLift }}
          className="group fixed right-5 z-[2147483647] rounded-full p-[1px] transition-[bottom,transform] duration-300 hover:-translate-y-0.5"
        >
          <span
            aria-hidden="true"
            className="tc-launcher-glow pointer-events-none absolute -inset-1 rounded-full bg-[linear-gradient(110deg,#22d3ee,#34d399,#22d3ee)] opacity-70"
          />
          <span className="relative flex items-center gap-2 rounded-full border border-cyan-200/25 bg-[#070d18]/95 py-1 pl-1 pr-2.5 shadow-[0_18px_45px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-emerald-400 text-[9.5px] font-black text-ink-950">
              TC
            </span>
            {composerFocused ? null : (
              <>
                <span className="text-[11px] font-semibold tracking-tight text-slate-100">
                  TransCreate
                </span>
                <kbd className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-sans text-[9px] font-medium text-slate-400">
                  ⌥⇧T
                </kbd>
              </>
            )}
          </span>
        </button>
      ) : (
        <div
          role="dialog"
          aria-label={`TransCreate for ${platform.name}`}
          className="tc-glass tc-rise fixed bottom-5 right-5 z-[2147483647] flex max-h-[84vh] w-[400px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border border-white/10 shadow-[0_35px_100px_-18px_rgba(0,0,0,0.9)]"
        >
          <header className="tc-dots border-b border-white/[0.07] px-3.5 pb-2.5 pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-cyan-300 to-emerald-400 text-[9.5px] font-black text-ink-950 shadow-lg shadow-cyan-500/20">
                  TC
                </span>
                <div>
                  <p className="text-[12px] font-semibold tracking-tight text-white">TransCreate</p>
                  <p className="text-[9px] uppercase tracking-[0.16em] text-slate-500">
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
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/20 bg-cyan-300/[0.07] px-2 py-1 text-[9px] font-medium text-cyan-100/90">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                {mode.badge}
              </span>
              <span className="truncate text-[8.5px] text-slate-600">{mode.note}</span>
            </div>
          </header>

          <div className="tc-scroll flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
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
                      <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-cyan-300/80">
                        Decoded context attached
                      </p>
                      <button
                        type="button"
                        onClick={() => setContext("")}
                        className="text-[9px] font-medium text-slate-500 transition hover:text-slate-300"
                      >
                        Remove
                      </button>
                    </div>
                    <p className="tc-scroll mt-1 max-h-20 overflow-y-auto whitespace-pre-wrap text-[10px] leading-relaxed text-slate-400">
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
                      className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-500"
                    >
                      Your {settings.nativeLang || "native-language"} draft
                    </label>
                    <span className="text-[9px] text-slate-600">{draft.length} chars</span>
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
                    placeholder={`Paste what you want to say in ${settings.nativeLang || "your language"}. We keep the intent and rebuild the delivery for ${platform.name}.`}
                    className="tc-scroll w-full resize-y rounded-xl border border-white/10 bg-ink-900/80 px-3 py-2.5 text-[12px] leading-relaxed text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/10"
                  />

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        Tone
                      </p>
                      <span className="text-[8.5px] text-slate-600">smooth segmented switch</span>
                    </div>
                    <div
                      role="group"
                      aria-label="Tone"
                      className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/20 p-1"
                    >
                      {TONES.map((option) => {
                        const active = tone === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setTone(option.id)}
                            className={`rounded-lg px-1.5 py-1.5 text-center transition-all duration-300 ${
                              active
                                ? "bg-gradient-to-b from-white/[0.14] to-white/[0.06] text-white shadow-[0_4px_16px_-4px_rgba(34,211,238,0.35)] ring-1 ring-cyan-300/30"
                                : "text-slate-500 hover:bg-white/[0.04] hover:text-slate-300"
                            }`}
                          >
                            <span className="block text-[10px] font-semibold leading-tight">
                              {option.label}
                            </span>
                            <span
                              className={`mt-0.5 block text-[8.5px] leading-tight ${
                                active ? "text-cyan-200/80" : "text-slate-600"
                              }`}
                            >
                              {option.hint}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={generating || !draft.trim()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-400 px-3 py-2.5 text-[12px] font-semibold text-ink-950 shadow-lg shadow-cyan-500/15 transition hover:brightness-110 active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-40"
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
                    className="w-full rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-[10.5px] font-medium text-slate-300 transition hover:bg-white/[0.07] hover:text-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Build zero-key super prompt
                  </button>
                  <p className="text-center text-[9px] text-slate-600">
                    ⌘/Ctrl + Enter to generate · ⌥⇧T to toggle
                  </p>
                </form>

                {bridge ? (
                  <SuperPromptCard
                    prompt={bridge.prompt}
                    targetId={bridge.targetId}
                    targetLabel={bridge.targetLabel}
                    includedInQuery={bridge.includedInQuery}
                    reason={bridgeReason}
                    copied={copiedKey === "bridge-prompt"}
                    onCopy={() => {
                      void handleCopy(bridge.prompt, "bridge-prompt");
                    }}
                    onCopyAndOpen={() => openBridgeWebAi(bridge)}
                    onOpenSettings={() => {
                      void openSettings();
                    }}
                  />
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
                        Settings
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
                  <div ref={resultsRef} className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        3 variants
                      </p>
                      <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[8.5px] text-slate-400">
                        {platform.name}
                        {engine ? ` · ${ENGINE_LABELS[engine]}` : ""}
                      </span>
                    </div>

                    {result.variants.map((variant, index) => {
                      const key = `variant-${index}`;
                      const warning =
                        result.culturalWarnings[index] ??
                        result.culturalWarnings[0] ??
                        "No specific cultural landmine detected for this angle.";
                      return (
                        <article
                          key={`${variant.label}-${index}`}
                          className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]"
                        >
                          <div className="flex items-start justify-between gap-2 px-3 pt-2.5">
                            <div className="min-w-0">
                              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/25 bg-cyan-300/[0.08] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.1em] text-cyan-200/90">
                                {variant.label}
                              </span>
                              <span className="ml-1.5 text-[8.5px] text-slate-600">
                                angle {index + 1}
                              </span>
                            </div>
                            <div className="max-w-[150px] text-right">
                              <p className="text-[7.5px] font-semibold uppercase tracking-[0.14em] text-emerald-300/60">
                                What changed
                              </p>
                              <p
                                title={variant.whyItWorks}
                                className="truncate text-[9px] font-medium text-emerald-100/90"
                              >
                                {changeSummary(variant.whyItWorks)}
                              </p>
                            </div>
                          </div>
                          <p className="whitespace-pre-wrap px-3 pb-2 pt-1.5 text-[12px] leading-relaxed text-slate-100">
                            {variant.text}
                          </p>
                          <p className="px-3 pb-2.5 text-[9.5px] leading-relaxed text-slate-500">
                            <span className="font-medium text-slate-400">Why it works: </span>
                            {variant.whyItWorks}
                          </p>
                          <div className="mx-3 mb-2.5 rounded-lg border border-amber-300/20 bg-amber-300/[0.07] px-2.5 py-1.5 text-[9.5px] leading-relaxed text-amber-100/85">
                            <span className="font-semibold text-amber-300/90">⚠ Cultural watch: </span>
                            {warning}
                          </div>
                          <div className="grid grid-cols-2 border-t border-white/[0.06]">
                            <button
                              type="button"
                              onClick={() => {
                                void handleCopy(variant.text, key);
                              }}
                              className="border-r border-white/[0.06] py-2 text-[10px] font-semibold text-slate-300 transition hover:bg-white/[0.05] hover:text-cyan-200"
                            >
                              {copiedKey === key ? "✓ Copied" : "Copy"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void handleInsert(variant.text, `${key}-insert`);
                              }}
                              className="py-2 text-[10px] font-semibold text-slate-300 transition hover:bg-white/[0.05] hover:text-emerald-200"
                            >
                              {copiedKey === `${key}-insert` ? "✓ Inserted" : "Insert"}
                            </button>
                          </div>
                        </article>
                      );
                    })}

                    {result.culturalWarnings.length > 3 ? (
                      <section className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2.5">
                        <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-amber-300/90">
                          More cultural warnings
                        </p>
                        <ul className="mt-1.5 space-y-1">
                          {result.culturalWarnings.slice(3).map((warning, index) => (
                            <li
                              key={`${warning}-${index}`}
                              className="text-[10px] leading-relaxed text-amber-100/80"
                            >
                              — {warning}
                            </li>
                          ))}
                        </ul>
                      </section>
                    ) : null}

                    <section className="rounded-xl border border-rose-400/20 bg-rose-400/[0.05] px-3 py-2.5">
                      <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-rose-300/90">
                        Blocked / replaced AI clichés
                      </p>
                      {result.detectedAiCliches.length > 0 ? (
                        <ul className="mt-1.5 space-y-1.5">
                          {result.detectedAiCliches.map((cliche, index) => (
                            <li
                              key={`${cliche.phrase}-${index}`}
                              className="text-[10px] leading-relaxed text-rose-100/75"
                            >
                              <span className="font-mono text-[9.5px] text-rose-200">
                                {cliche.phrase}
                              </span>{" "}
                              — {cliche.explanation}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-[10px] text-rose-100/60">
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

          <footer className="flex items-center justify-between border-t border-white/[0.07] bg-black/20 px-3.5 py-2 text-[8.5px] text-slate-600">
            <span>Zero-key first · key optional</span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-sans text-[8.5px] text-slate-400">
                ⌥⇧T
              </kbd>
              toggle
            </span>
          </footer>
        </div>
      )}
    </>
  );
}
