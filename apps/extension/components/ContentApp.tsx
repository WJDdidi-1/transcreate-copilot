import {
  languageNativeName,
  type PlatformRule,
  type TranscreateInput,
  type TranscreateResponse,
  type TranscreateTone,
  type VibeCheckResponse,
} from "@transcreate/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import { copyText } from "../lib/clipboard";
import type { BridgePayload, DirectEngineId } from "../lib/engine-contract";
import { useI18n, type TFunction } from "../lib/i18n";
import { insertIntoFocusedEditable, trackFocus } from "../lib/insert";
import { describeError, sendBackground, type BackgroundError } from "../lib/messaging";
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, type PublicSettings } from "../lib/settings";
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
  uiLanguage: "en",
  nativeLang: "en",
  nativeLangName: "English",
  ollamaBaseUrl: DEFAULT_SETTINGS.ollamaBaseUrl,
  ollamaModel: DEFAULT_SETTINGS.ollamaModel,
  webAiTarget: DEFAULT_SETTINGS.webAiTarget,
  customWebAiName: DEFAULT_SETTINGS.customWebAiName,
  customWebAiUrl: DEFAULT_SETTINGS.customWebAiUrl,
  personaBio: DEFAULT_SETTINGS.personaBio,
  defaultTone: DEFAULT_SETTINGS.defaultTone,
  autoInsert: DEFAULT_SETTINGS.autoInsert,
  hasApiKey: false,
};

const ENGINE_KEY: Record<DirectEngineId | "bridge", "browserAi" | "ollama" | "custom" | "bridge"> = {
  "browser-ai": "browserAi",
  ollama: "ollama",
  custom: "custom",
  bridge: "bridge",
};

function engineLabel(t: TFunction, engine: DirectEngineId | "bridge"): string {
  return t(`engine.label.${ENGINE_KEY[engine]}`);
}

interface PlatformMode {
  badge: string;
  note: string;
}

function platformMode(platform: PlatformRule, t: TFunction): PlatformMode {
  switch (platform.id) {
    case "reddit":
      return { badge: t("platform.reddit.badge"), note: t("platform.reddit.note") };
    case "x":
      return { badge: t("platform.x.badge"), note: t("platform.x.note") };
    case "producthunt":
      return { badge: t("platform.producthunt.badge"), note: t("platform.producthunt.note") };
    default:
      return {
        badge: t("platform.generic.badge", { platform: platform.name }),
        note: t("platform.generic.note"),
      };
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

type Temperature = {
  key: "heated" | "warm" | "cool" | "neutral";
  level: 1 | 2 | 3;
};

/** Map the model's prose vibe onto the three-step temperature meter. */
function readTemperature(vibe: string): Temperature {
  const text = vibe.toLowerCase();
  if (
    /(heated|hostile|angry|tense|frustrat|aggressive|toxic|defensive|snark|polarized|outrage|annoyed)/.test(
      text,
    )
  ) {
    return { key: "heated", level: 3 };
  }
  if (
    /(warm|friendly|enthusiastic|excited|supportive|playful|curious|hopeful|generous|kind|joking)/.test(
      text,
    )
  ) {
    return { key: "warm", level: 2 };
  }
  if (/(cool|neutral|flat|detached|dry|mixed|lukewarm|calm|measured|reserved)/.test(text)) {
    return { key: "cool", level: 1 };
  }
  return { key: "neutral", level: 1 };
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

function TemperatureMeter({
  temperature,
  label,
}: {
  temperature: Temperature;
  label: string;
}) {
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
        {label}
      </span>
    </span>
  );
}

export default function ContentApp({ platform, shadowHost }: ContentAppProps) {
  const { t } = useI18n();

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
  const [launcherIdle, setLauncherIdle] = useState(false);
  const [launcherHovered, setLauncherHovered] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const copyTimer = useRef<number | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const toneTouched = useRef(false);

  const mode = platformMode(platform, t);
  // Display the language in its own script inside the UI; prompts keep the
  // English name (`nativeLangName`) because the model instructions are English.
  const nativeLabel = languageNativeName(settings.nativeLang);

  const refreshSettings = useCallback(async () => {
    const response = await sendBackground({ type: "settings:public" });
    if (response.ok) {
      setSettings(response.data);
      if (!toneTouched.current) {
        setTone(response.data.defaultTone);
      }
    }
    setSettingsReady(true);
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  // The UI language lives in the provider; the content script still needs the
  // native language, tone, persona, and auto-insert settings. Re-read them when
  // the popup or settings page writes to storage, so the in-page UI switches
  // language and defaults without a reload.
  useEffect(() => {
    const onChanged = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string,
    ): void => {
      if (areaName === "local" && SETTINGS_STORAGE_KEY in changes) {
        void refreshSettings();
      }
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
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

  // After three seconds without interaction the launcher becomes a quiet,
  // semi-transparent capsule. Hovering (or keyboard focus) restores it and
  // reveals the shortcut hint; the timer restarts on leave.
  useEffect(() => {
    if (drawerOpen || launcherHovered) {
      setLauncherIdle(false);
      return;
    }
    const timer = window.setTimeout(() => setLauncherIdle(true), 3_000);
    return () => window.clearTimeout(timer);
  }, [drawerOpen, launcherHovered]);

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
      flashNotice("error", t("drawer.notice.clipboardBlocked"));
    }
    return copied;
  }

  async function handleInsert(text: string, key: string) {
    if (insertIntoFocusedEditable(text)) {
      flashNotice("success", t("drawer.notice.inserted"));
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
      copied ? t("drawer.notice.copiedInstead") : t("drawer.notice.noField"),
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
        ? t("drawer.notice.bridgePrefilled", { target: payload.targetLabel })
        : t("drawer.notice.bridgeOpened", { target: payload.targetLabel }),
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
        nativeLang: settings.nativeLangName || "English",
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
    flashNotice("success", t("drawer.notice.replyLoaded"));
    window.setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(reply.length, reply.length);
    }, 140);
  }

  function currentInput(sourceText: string): TranscreateInput {
    return {
      sourceText,
      sourceLang: settings.nativeLangName || "English",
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
      if (settings.autoInsert) {
        const first = response.data.data.variants[0];
        if (first && insertIntoFocusedEditable(first.text)) {
          flashNotice("success", t("drawer.notice.inserted"));
        }
      }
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
      setBridgeReason(t("drawer.bridgeReason"));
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

  const tones: { id: TranscreateTone; label: string; hint: string }[] = [
    { id: "casual", label: t("tone.casual"), hint: t("toneHint.casual") },
    { id: "technical", label: t("tone.technical"), hint: t("toneHint.technical") },
    { id: "storytelling", label: t("tone.storytelling"), hint: t("toneHint.storytelling") },
  ];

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
          aria-label={t("marker.aria", { platform: platform.name })}
        >
          <span className="text-[11px] leading-none">✨</span>
          {t("marker.readVibe")}
        </button>
      ) : null}

      {vibeState ? (
        <div
          style={vibePanelStyle}
          role="dialog"
          aria-label={t("vibe.aria")}
          className="tc-rise fixed z-[2147483647] flex max-h-[min(68vh,500px)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#080d17]/97 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-cyan-300 to-emerald-400 text-[8.5px] font-black text-ink-950">
                TC
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold leading-tight text-white">{t("vibe.title")}</p>
                <p className="truncate text-[9px] text-slate-500">
                  {platform.name} · {nativeLabel}
                  {vibeState.engine ? ` · ${engineLabel(t, vibeState.engine)}` : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setVibeState(null);
                setMarker(null);
              }}
              aria-label={t("vibe.close")}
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
                <p className="font-semibold">{t("vibe.failed")}</p>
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
                    {t("common.retry")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void openSettings();
                    }}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10"
                  >
                    {t("common.settings")}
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
                reason={vibeState.reason ?? t("drawer.bridgeFallbackReason")}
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
                      {t("vibe.vibeTemperature")}
                    </p>
                    <TemperatureMeter
                      temperature={temperature}
                      label={t(`vibe.temperature.${temperature.key}`)}
                    />
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-100">
                    {vibeState.data.vibe}
                  </p>
                  <p className="mt-1.5 border-t border-white/[0.06] pt-1.5 text-[10.5px] leading-relaxed text-slate-400">
                    <span className="font-medium text-slate-300">{t("vibe.betweenLines")} </span>
                    {vibeState.data.subtext}
                  </p>
                </section>

                <section>
                  <p className="px-0.5 text-[8.5px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                    {t("vibe.slang")}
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
                      {t("vibe.noSlang")}
                    </p>
                  )}
                </section>

                <section>
                  <div className="flex items-center justify-between px-0.5">
                    <p className="text-[8.5px] font-semibold uppercase tracking-[0.16em] text-cyan-300/80">
                      {t("vibe.replyAngles")}
                    </p>
                    <span className="text-[8.5px] text-slate-600">{t("vibe.clickToUse")}</span>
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
                              {t("vibe.use")}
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
                  {t("vibe.openDrawer")}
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
          onPointerEnter={() => {
            setLauncherHovered(true);
            setLauncherIdle(false);
          }}
          onPointerLeave={() => setLauncherHovered(false)}
          onFocus={() => {
            setLauncherHovered(true);
            setLauncherIdle(false);
          }}
          onBlur={() => setLauncherHovered(false)}
          title={t("drawer.launcherTitle", { platform: platform.name })}
          aria-label={t("drawer.launcherAria", { platform: platform.name })}
          style={{ bottom: 24 + launcherLift }}
          className={`group fixed right-5 z-[2147483647] rounded-full p-[1px] transition-[bottom,transform,opacity] duration-300 hover:-translate-y-0.5 focus-visible:opacity-100 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
            launcherIdle ? "opacity-45 hover:opacity-100" : "opacity-100"
          }`}
        >
          <span
            aria-hidden="true"
            className="tc-launcher-glow pointer-events-none absolute -inset-1 rounded-full bg-[linear-gradient(110deg,#22d3ee,#34d399,#22d3ee)] opacity-70"
          />
          <span className="relative flex items-center gap-2 rounded-full border border-cyan-200/25 bg-[#070d18]/95 py-1 pl-1 pr-2.5 shadow-[0_18px_45px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-emerald-400 text-[9.5px] font-black text-ink-950">
              TC
            </span>
            {composerFocused || (launcherIdle && !launcherHovered) ? null : (
              <>
                <span className="text-[11px] font-semibold tracking-tight text-slate-100">
                  {t("drawer.title")}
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
          aria-label={t("drawer.dialogAria", { platform: platform.name })}
          className="tc-glass tc-rise fixed bottom-5 right-5 z-[2147483647] flex max-h-[84vh] w-[400px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border border-white/10 shadow-[0_35px_100px_-18px_rgba(0,0,0,0.9)]"
        >
          <header className="tc-dots border-b border-white/[0.07] px-3.5 pb-2.5 pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-cyan-300 to-emerald-400 text-[9.5px] font-black text-ink-950 shadow-lg shadow-cyan-500/20">
                  TC
                </span>
                <div>
                  <p className="text-[12px] font-semibold tracking-tight text-white">{t("drawer.title")}</p>
                  <p className="text-[9px] uppercase tracking-[0.16em] text-slate-500">
                    {t("drawer.tuned", { platform: platform.name })}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void openSettings();
                  }}
                  title={t("drawer.openSettings")}
                  aria-label={t("drawer.openSettings")}
                  className="grid h-7 w-7 place-items-center rounded-md text-[13px] text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
                >
                  ⚙
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  title={t("drawer.collapse")}
                  aria-label={t("drawer.collapse")}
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
                {t("drawer.loadingSettings")}
              </div>
            ) : (
              <>
                {context ? (
                  <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.06] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-cyan-300/80">
                        {t("drawer.contextAttached")}
                      </p>
                      <button
                        type="button"
                        onClick={() => setContext("")}
                        className="text-[9px] font-medium text-slate-500 transition hover:text-slate-300"
                      >
                        {t("common.remove")}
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
                      {t("drawer.draftLabel", { language: nativeLabel })}
                    </label>
                    <span className="text-[9px] text-slate-600">
                      {t("drawer.chars", { count: draft.length })}
                    </span>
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
                    placeholder={t("drawer.placeholder", {
                      language: nativeLabel,
                      platform: platform.name,
                    })}
                    className="tc-scroll w-full resize-y rounded-xl border border-white/10 bg-ink-900/80 px-3 py-2.5 text-[12px] leading-relaxed text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/10"
                  />

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        {t("drawer.tone")}
                      </p>
                      <span className="text-[8.5px] text-slate-600">{t("drawer.toneHint")}</span>
                    </div>
                    <div
                      role="group"
                      aria-label={t("drawer.tone")}
                      className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/20 p-1"
                    >
                      {tones.map((option) => {
                        const active = tone === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              toneTouched.current = true;
                              setTone(option.id);
                            }}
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
                    {generating
                      ? t("drawer.generating", { platform: platform.name })
                      : t("drawer.generate")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void generateSuperPrompt();
                    }}
                    disabled={generating || !draft.trim()}
                    className="w-full rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 text-[10.5px] font-medium text-slate-300 transition hover:bg-white/[0.07] hover:text-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {t("drawer.buildSuperPrompt")}
                  </button>
                  <p className="text-center text-[9px] text-slate-600">{t("drawer.shortcutHint")}</p>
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
                    <p className="font-semibold">{t("error.transcreateFailed")}</p>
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
                        {t("common.retry")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void openSettings();
                        }}
                        className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10"
                      >
                        {t("common.settings")}
                      </button>
                    </div>
                  </div>
                ) : null}

                {generating ? (
                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center gap-2 text-[10.5px] text-slate-400">
                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
                      {t("drawer.generatingTitle", { platform: platform.name })}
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
                        {t("drawer.variants")}
                      </p>
                      <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[8.5px] text-slate-400">
                        {platform.name}
                        {engine ? ` · ${engineLabel(t, engine)}` : ""}
                      </span>
                    </div>

                    {result.variants.map((variant, index) => {
                      const key = `variant-${index}`;
                      const warning =
                        result.culturalWarnings[index] ??
                        result.culturalWarnings[0] ??
                        t("drawer.noWarning");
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
                                {t("drawer.angle", { index: index + 1 })}
                              </span>
                            </div>
                            <div className="max-w-[150px] text-right">
                              <p className="text-[7.5px] font-semibold uppercase tracking-[0.14em] text-emerald-300/60">
                                {t("drawer.whatChanged")}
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
                            <span className="font-medium text-slate-400">{t("drawer.whyItWorks")} </span>
                            {variant.whyItWorks}
                          </p>
                          <div className="mx-3 mb-2.5 rounded-lg border border-amber-300/20 bg-amber-300/[0.07] px-2.5 py-1.5 text-[9.5px] leading-relaxed text-amber-100/85">
                            <span className="font-semibold text-amber-300/90">
                              {t("drawer.culturalWatch")}
                            </span>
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
                              {copiedKey === key
                                ? `✓ ${t("common.copied")}`
                                : t("common.copy")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void handleInsert(variant.text, `${key}-insert`);
                              }}
                              className="py-2 text-[10px] font-semibold text-slate-300 transition hover:bg-white/[0.05] hover:text-emerald-200"
                            >
                              {copiedKey === `${key}-insert`
                                ? `✓ ${t("common.inserted")}`
                                : t("common.insert")}
                            </button>
                          </div>
                        </article>
                      );
                    })}

                    {result.culturalWarnings.length > 3 ? (
                      <section className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2.5">
                        <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-amber-300/90">
                          {t("drawer.moreWarnings")}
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
                        {t("drawer.cliches")}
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
                        <p className="mt-1 text-[10px] text-rose-100/60">{t("drawer.noCliches")}</p>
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
            <span>{t("drawer.footerZeroKey")}</span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-white/10 bg-white/[0.05] px-1 py-0.5 font-sans text-[8.5px] text-slate-400">
                ⌥⇧T
              </kbd>
              {t("drawer.footerToggle")}
            </span>
          </footer>
        </div>
      )}
    </>
  );
}
