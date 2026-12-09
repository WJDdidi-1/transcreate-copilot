import {
  WEB_AI_TARGETS,
  type ConnectionTestResult,
  type OllamaModel,
} from "@transcreate/core";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { browser } from "wxt/browser";
import type { EngineStatus } from "../lib/engine-contract";
import { describeError, sendBackground, type BackgroundError } from "../lib/messaging";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  type EngineMode,
  type ExtensionSettings,
} from "../lib/settings";

interface SettingsPageProps {
  variant: "popup" | "options";
}

interface Feedback {
  kind: "success" | "error";
  title: string;
  detail?: string;
}

const inputClass =
  "w-full rounded-xl border border-white/10 bg-ink-900 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/15";

const MODES: { id: EngineMode; title: string; detail: string }[] = [
  {
    id: "zero",
    title: "No API (default)",
    detail: "Chrome built-in AI on-device, then a copy/open web-AI bridge. No key, no account.",
  },
  {
    id: "ollama",
    title: "Local Ollama",
    detail: "Scan installed models on this computer. Runs locally and needs no key.",
  },
  {
    id: "custom",
    title: "Custom API key",
    detail: "Any OpenAI-compatible endpoint with your own key (BYOK).",
  },
];

function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400"
      >
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{hint}</p> : null}
    </div>
  );
}

function feedbackText(error: BackgroundError): string {
  const detail = error.details?.trim();
  return detail ? `${describeError(error)} — ${detail}` : describeError(error);
}

function browserAiBadge(status: EngineStatus | null): { text: string; tone: string } {
  if (!status) {
    return { text: "Checking…", tone: "border-white/10 bg-white/5 text-slate-400" };
  }
  switch (status.browserAi) {
    case "available":
      return {
        text: "Ready on this device",
        tone: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
      };
    case "downloadable":
      return {
        text: "Model not downloaded",
        tone: "border-amber-400/25 bg-amber-400/10 text-amber-300",
      };
    case "downloading":
      return {
        text: "Model downloading",
        tone: "border-amber-400/25 bg-amber-400/10 text-amber-300",
      };
    case "unavailable":
      return {
        text: "Not available here",
        tone: "border-slate-400/20 bg-slate-400/10 text-slate-400",
      };
    case "unknown":
      return {
        text: "Unknown support",
        tone: "border-slate-400/20 bg-slate-400/10 text-slate-400",
      };
  }
}

export default function SettingsPage({ variant }: SettingsPageProps) {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([]);

  async function refreshStatus() {
    const response = await sendBackground({ type: "engines:status" });
    if (response.ok) {
      setEngineStatus(response.data);
    }
  }

  useEffect(() => {
    let active = true;
    loadSettings()
      .then((loaded) => {
        if (active) {
          setSettings(loaded);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setFeedback({
            kind: "error",
            title: "Could not load settings",
            detail: error instanceof Error ? error.message : String(error),
          });
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    void refreshStatus();
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof ExtensionSettings>(key: K, value: ExtensionSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setFeedback(null);
    setTestResult(null);
  }

  function chooseMode(mode: EngineMode) {
    update("mode", mode);
    if (mode === "ollama") {
      void detectOllamaModels(settings.ollamaBaseUrl);
    }
  }

  async function detectOllamaModels(baseUrl: string) {
    setDetecting(true);
    setFeedback(null);
    setTestResult(null);

    const response = await sendBackground({ type: "ollama:models", baseUrl });
    setDetecting(false);

    if (!response.ok) {
      setOllamaModels([]);
      setFeedback({
        kind: "error",
        title: "Ollama not detected",
        detail: feedbackText(response.error),
      });
      return;
    }

    setOllamaModels(response.data.models);
    if (response.data.models.length === 0) {
      setFeedback({
        kind: "error",
        title: "Ollama is running, but no models are installed",
        detail: "Run `ollama pull llama3.2` (or another model) in a terminal, then detect again.",
      });
      return;
    }

    const names = response.data.models.map((model) => model.name);
    if (!settings.ollamaModel || !names.includes(settings.ollamaModel)) {
      const first = names[0];
      if (first) {
        update("ollamaModel", first);
      }
    }
    setFeedback({
      kind: "success",
      title: `Found ${names.length} local model${names.length === 1 ? "" : "s"}`,
      detail: "Pick one below. Ollama runs on this computer and needs no API key.",
    });
    void refreshStatus();
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    setTestResult(null);

    const response = await sendBackground({ type: "settings:save", settings });
    setSaving(false);

    if (response.ok) {
      setSettings(response.data);
      setFeedback({
        kind: "success",
        title: "Settings saved",
        detail:
          "Zero-key mode needs no key. If you add one, it lives only in chrome.storage.local and is sent only to your custom endpoint.",
      });
      void refreshStatus();
    } else {
      setFeedback({ kind: "error", title: "Could not save", detail: feedbackText(response.error) });
    }
  }

  async function handleTest() {
    setTesting(true);
    setFeedback(null);
    setTestResult(null);

    const response = await sendBackground({ type: "llm:test", settings });
    setTesting(false);

    if (response.ok) {
      setTestResult(response.data);
      setFeedback({
        kind: "success",
        title: "Connection works",
        detail: `${response.data.model} answered in ${response.data.latencyMs} ms: “${response.data.reply}”`,
      });
    } else {
      setFeedback({
        kind: "error",
        title: "Connection failed",
        detail: feedbackText(response.error),
      });
    }
  }

  const configured = settings.apiKey.trim().length > 0;
  const badge = browserAiBadge(engineStatus);
  const headerBadge =
    settings.mode === "custom"
      ? configured
        ? { text: "Key configured", tone: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300", dot: "bg-emerald-400" }
        : { text: "Key optional", tone: "border-amber-400/25 bg-amber-400/10 text-amber-300", dot: "bg-amber-400" }
      : settings.mode === "ollama"
        ? { text: "Local · no key", tone: "border-cyan-400/25 bg-cyan-400/10 text-cyan-300", dot: "bg-cyan-400" }
        : { text: "No key needed", tone: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300", dot: "bg-emerald-400" };

  if (loading) {
    return (
      <div
        className={
          variant === "popup"
            ? "grid w-[400px] place-items-center p-10 text-sm text-slate-400"
            : "grid min-h-screen place-items-center text-sm text-slate-400"
        }
      >
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
          Loading settings…
        </span>
      </div>
    );
  }

  return (
    <div
      className={
        variant === "popup"
          ? "w-[400px] bg-ink-950"
          : "min-h-screen w-full bg-ink-950 text-slate-100"
      }
    >
      <div className={variant === "popup" ? "p-5" : "mx-auto w-full max-w-2xl px-6 py-10"}>
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-cyan-300 to-emerald-400 text-[13px] font-black tracking-tight text-ink-950 shadow-lg shadow-cyan-500/20">
              TC
            </div>
            <div>
              <h1 className="text-[15px] font-semibold tracking-tight text-white">
                TransCreate Copilot
              </h1>
              <p className="text-[11px] text-slate-400">Write like a native — no key required.</p>
            </div>
          </div>
          <span
            className={`mt-0.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${headerBadge.tone}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${headerBadge.dot}`} />
            {headerBadge.text}
          </span>
        </header>

        <form
          onSubmit={(event) => {
            void handleSave(event);
          }}
          className="mt-5 space-y-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 shadow-2xl shadow-black/40"
        >
          <fieldset>
            <legend className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
              Generation mode
            </legend>
            <div role="radiogroup" aria-label="Generation mode" className="grid gap-2">
              {MODES.map((mode) => {
                const active = settings.mode === mode.id;
                return (
                  <label
                    key={mode.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                      active
                        ? "border-cyan-400/40 bg-cyan-400/[0.07]"
                        : "border-white/10 bg-white/[0.02] hover:border-white/20"
                    }`}
                  >
                    <input
                      type="radio"
                      name="mode"
                      value={mode.id}
                      checked={active}
                      onChange={() => chooseMode(mode.id)}
                      className="mt-1 h-3.5 w-3.5 accent-cyan-400"
                    />
                    <span>
                      <span className="block text-[12px] font-semibold text-slate-100">
                        {mode.title}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">
                        {mode.detail}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {settings.mode === "zero" ? (
            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-slate-200">
                    Chrome built-in AI + web-AI bridge
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    TransCreate first tries Chrome&apos;s on-device model. If it is unavailable, it
                    assembles a complete transcreation brief and either copies it or opens the web AI
                    you choose below. No key, account, or TransCreate server.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void refreshStatus();
                  }}
                  className="shrink-0 rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10"
                >
                  Recheck
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${badge.tone}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  Built-in AI: {badge.text}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${
                    engineStatus?.ollamaReachable
                      ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                      : "border-white/10 bg-white/5 text-slate-400"
                  }`}
                >
                  Ollama:{" "}
                  {engineStatus?.ollamaReachable
                    ? `detected (${engineStatus.ollamaModels.length} models)`
                    : "not detected"}
                </span>
              </div>
              <p className="text-[10.5px] leading-relaxed text-slate-500">
                {engineStatus?.browserAiMessage ??
                  "Chrome built-in AI needs Chrome with the LanguageModel API enabled and the on-device model downloaded."}
              </p>
            </section>
          ) : null}

          {settings.mode === "ollama" ? (
            <section className="space-y-4 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div>
                <p className="text-[12px] font-semibold text-slate-200">Local Ollama (no key)</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Start Ollama with <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[10px]">ollama serve</code>,
                  pull at least one model, then detect it. The extension reuses the OpenAI-compatible
                  path, so nothing leaves your machine.
                </p>
              </div>

              <Field
                label="Ollama base URL"
                htmlFor="ollamaBaseUrl"
                hint="Usually http://localhost:11434/v1. No API key is needed."
              >
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="ollamaBaseUrl"
                    name="ollamaBaseUrl"
                    type="url"
                    spellCheck={false}
                    autoComplete="off"
                    className={`${inputClass} flex-1`}
                    placeholder="http://localhost:11434/v1"
                    value={settings.ollamaBaseUrl}
                    onChange={(event) => update("ollamaBaseUrl", event.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void detectOllamaModels(settings.ollamaBaseUrl);
                    }}
                    disabled={detecting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2.5 text-[12px] font-semibold text-cyan-200 transition hover:bg-cyan-400/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {detecting ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-cyan-200/30 border-t-cyan-200" />
                    ) : null}
                    {detecting ? "Scanning…" : "Detect models"}
                  </button>
                </div>
              </Field>

              <Field
                label="Local model"
                htmlFor="ollamaModel"
                hint={
                  ollamaModels.length > 0
                    ? "Detected models on this machine. Pick one to use for generation."
                    : "Detect models to list them, or type an installed model name such as llama3.2:latest."
                }
              >
                {ollamaModels.length > 0 ? (
                  <select
                    id="ollamaModel"
                    name="ollamaModel"
                    className={inputClass}
                    value={settings.ollamaModel}
                    onChange={(event) => update("ollamaModel", event.target.value)}
                  >
                    <option value="">Choose a detected model…</option>
                    {settings.ollamaModel &&
                    !ollamaModels.some((model) => model.name === settings.ollamaModel) ? (
                      <option value={settings.ollamaModel}>{settings.ollamaModel} (saved)</option>
                    ) : null}
                    {ollamaModels.map((model) => (
                      <option key={model.name} value={model.name}>
                        {model.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="ollamaModel"
                    name="ollamaModel"
                    type="text"
                    spellCheck={false}
                    autoComplete="off"
                    className={inputClass}
                    placeholder="llama3.2:latest"
                    value={settings.ollamaModel}
                    onChange={(event) => update("ollamaModel", event.target.value)}
                  />
                )}
              </Field>

              {engineStatus?.ollamaHint ? (
                <p className="text-[10.5px] leading-relaxed text-amber-300/80">
                  {engineStatus.ollamaHint}
                </p>
              ) : null}
            </section>
          ) : null}

          {settings.mode === "custom" ? (
            <section className="space-y-4 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div>
                <p className="text-[12px] font-semibold text-slate-200">Custom API key (BYOK)</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  These saved values are kept when you switch modes. If you leave the key empty, the
                  drawer falls back to the key-free bridge instead of blocking.
                </p>
              </div>

              <Field
                label="API Base URL"
                htmlFor="baseUrl"
                hint="Any OpenAI-compatible endpoint. The extension appends /chat/completions."
              >
                <input
                  id="baseUrl"
                  name="baseUrl"
                  type="url"
                  spellCheck={false}
                  autoComplete="off"
                  className={inputClass}
                  placeholder="https://api.openai.com/v1"
                  value={settings.baseUrl}
                  onChange={(event) => update("baseUrl", event.target.value)}
                />
              </Field>

              <Field
                label="API Key"
                htmlFor="apiKey"
                hint="Stored only in chrome.storage.local and sent only to the endpoint above, through the background worker."
              >
                <div className="relative">
                  <input
                    id="apiKey"
                    name="apiKey"
                    type={showKey ? "text" : "password"}
                    spellCheck={false}
                    autoComplete="off"
                    className={`${inputClass} pr-16 font-mono`}
                    placeholder="sk-…"
                    value={settings.apiKey}
                    onChange={(event) => update("apiKey", event.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((visible) => !visible)}
                    className="absolute inset-y-0 right-0 rounded-r-xl px-3 text-[11px] font-medium text-slate-400 transition hover:text-cyan-300"
                    aria-label={showKey ? "Hide API key" : "Show API key"}
                  >
                    {showKey ? "Hide" : "Show"}
                  </button>
                </div>
              </Field>

              <Field label="Model Name" htmlFor="model">
                <input
                  id="model"
                  name="model"
                  type="text"
                  spellCheck={false}
                  autoComplete="off"
                  className={inputClass}
                  placeholder="gpt-4o-mini"
                  value={settings.model}
                  onChange={(event) => update("model", event.target.value)}
                />
              </Field>

              <button
                type="button"
                onClick={() => {
                  void handleTest();
                }}
                disabled={saving || testing || !configured}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {testing ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-500 border-t-cyan-300" />
                ) : null}
                {testing ? "Testing…" : "Test connection"}
              </button>
            </section>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Default native language" htmlFor="nativeLang">
              <input
                id="nativeLang"
                name="nativeLang"
                type="text"
                className={inputClass}
                placeholder="Simplified Chinese"
                value={settings.nativeLang}
                onChange={(event) => update("nativeLang", event.target.value)}
              />
            </Field>

            <Field
              label="Web AI for the zero-key bridge"
              htmlFor="webAiTarget"
              hint="The prompt is copied to your clipboard and this site opens."
            >
              <select
                id="webAiTarget"
                name="webAiTarget"
                className={inputClass}
                value={settings.webAiTarget}
                onChange={(event) => update("webAiTarget", event.target.value as ExtensionSettings["webAiTarget"])}
              >
                {WEB_AI_TARGETS.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field
            label="Persona Bio"
            htmlFor="personaBio"
            hint="Your background, product, or voice. Keeps variants in character; never used to invent facts."
          >
            <textarea
              id="personaBio"
              name="personaBio"
              rows={3}
              className={`${inputClass} resize-y leading-relaxed`}
              placeholder="Indie developer in Shanghai building a note-taking tool for researchers. Prefer plain, slightly self-deprecating English."
              value={settings.personaBio}
              onChange={(event) => update("personaBio", event.target.value)}
            />
          </Field>

          {feedback ? (
            <div
              role={feedback.kind === "error" ? "alert" : "status"}
              className={`rounded-xl border px-3 py-2.5 text-[12px] leading-relaxed ${
                feedback.kind === "success"
                  ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200"
                  : "border-rose-400/25 bg-rose-400/10 text-rose-200"
              }`}
            >
              <p className="font-semibold">{feedback.title}</p>
              {feedback.detail ? (
                <p className="mt-1 whitespace-pre-wrap break-words opacity-90">{feedback.detail}</p>
              ) : null}
            </div>
          ) : null}

          {testResult ? (
            <p className="text-[11px] text-slate-500">
              Probe reply: <span className="font-mono text-slate-300">{testResult.reply}</span>
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
            ) : null}
            {saving ? "Saving…" : "Save settings"}
          </button>
        </form>

        {variant === "popup" ? (
          <div className="mt-4 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              In-page shortcut: <kbd className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">Alt+Shift+T</kbd>
            </span>
            <button
              type="button"
              onClick={() => {
                void browser.runtime.openOptionsPage();
              }}
              className="font-medium text-cyan-300/80 transition hover:text-cyan-200"
            >
              Full settings →
            </button>
          </div>
        ) : (
          <section className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              {
                title: "Works with no key",
                body: "Chrome's on-device AI and a copy/open web-AI bridge are first-class engines, not fallbacks hidden behind a paywall.",
              },
              {
                title: "Local or your endpoint",
                body: "Prefer privacy? Run Ollama locally with zero config, or point at any OpenAI-compatible endpoint when you want to.",
              },
              {
                title: "In the page",
                body: "Select foreign text to decode its vibe, or open the floating drawer to transcreate a draft into three variants.",
              },
            ].map((card) => (
              <div key={card.title} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[12px] font-semibold text-slate-200">{card.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{card.body}</p>
              </div>
            ))}
          </section>
        )}

        <footer className="mt-5 flex items-center justify-between text-[10px] text-slate-600">
          <span>v0.1.0 · MIT · zero-key first</span>
          <span>No analytics. No servers. No accounts.</span>
        </footer>
      </div>
    </div>
  );
}
