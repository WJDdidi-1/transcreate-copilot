import {
  WEB_AI_TARGETS,
  getWebAiTarget,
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
import { WebAiIcon } from "./WebAiIcon";

interface Feedback {
  kind: "success" | "error";
  title: string;
  detail?: string;
}

const MODES: { id: EngineMode; title: string; detail: string }[] = [
  { id: "zero", title: "Zero-key", detail: "Chrome AI + web-AI bridge" },
  { id: "ollama", title: "Local Ollama", detail: "Runs on this computer" },
  { id: "custom", title: "Custom API", detail: "Your OpenAI-compatible key" },
];

const LANGUAGE_SUGGESTIONS = [
  "Simplified Chinese",
  "Traditional Chinese",
  "Japanese",
  "Korean",
  "Spanish",
  "French",
  "German",
  "Portuguese",
];

const inputClass =
  "w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-[12px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-400/15 dark:border-white/10 dark:bg-[#0a101c] dark:text-slate-100 dark:placeholder:text-slate-600";

const labelClass =
  "mb-1.5 block text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400";

function feedbackText(error: BackgroundError): string {
  const detail = error.details?.trim();
  return detail ? `${describeError(error)} — ${detail}` : describeError(error);
}

function engineReadout(
  settings: ExtensionSettings,
  status: EngineStatus | null,
): { title: string; detail: string; zeroKey: boolean } {
  if (status?.browserAi === "available") {
    return {
      title: "Chrome built-in AI · on-device",
      detail: "The model runs locally in Chrome. Nothing leaves this computer.",
      zeroKey: true,
    };
  }

  if (settings.mode === "ollama" && status?.ollamaReachable) {
    return {
      title: `Ollama · ${settings.ollamaModel || "local model"}`,
      detail: "Runs on this computer through localhost. No key, no cloud.",
      zeroKey: true,
    };
  }

  if (settings.mode === "custom" && settings.apiKey.trim()) {
    return {
      title: `Your API · ${settings.model || "custom endpoint"}`,
      detail: status?.browserAi === "downloadable"
        ? "Your saved endpoint is used first. The Chrome model can still be downloaded later."
        : "Your saved endpoint is used first. The zero-key bridge stays available as a fallback.",
      zeroKey: false,
    };
  }

  const target = getWebAiTarget(settings.webAiTarget);
  return {
    title: `Web-AI bridge → ${target.label}`,
    detail:
      status?.browserAi === "downloadable"
        ? "A full super prompt is assembled locally and opened in your chosen web AI. No key."
        : "Chrome's on-device model is not ready yet, so the bridge is the active engine. No key.",
    zeroKey: true,
  };
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className={labelClass}>
        {label}
      </label>
      {children}
      {hint ? (
        <p className="mt-1 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** The 380px popup: readiness first, three zero-key controls, advanced folded away. */
export default function PopupSettings() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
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
        title: "Saved",
        detail: "Zero-key needs no key. A custom key stays in chrome.storage.local.",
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
  const readout = engineReadout(settings, engineStatus);
  const readiness = readout.zeroKey
    ? "Ready out of the box · No API key"
    : "Ready · Your model is active";

  if (loading) {
    return (
      <div className="grid w-[380px] place-items-center bg-[#f3f4f7] px-8 py-14 dark:bg-[#060a12]">
        <span className="flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-500 dark:border-slate-700 dark:border-t-emerald-400" />
          Loading…
        </span>
      </div>
    );
  }

  return (
    <div className="w-[380px] bg-[#f3f4f7] text-slate-900 dark:bg-[#060a12] dark:text-slate-100">
      <div className="space-y-3 p-4">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-400 text-[11px] font-black tracking-tight text-[#04121b] shadow-lg shadow-emerald-500/20">
              TC
            </span>
            <div>
              <p className="text-[13px] font-semibold leading-tight tracking-tight">
                TransCreate Copilot
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Write like a native of the community.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-50 px-2 py-1 text-[9px] font-semibold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
            v0.1
          </span>
        </header>

        <section className="relative overflow-hidden rounded-2xl border border-black/[0.06] bg-white p-3.5 shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)] dark:border-white/[0.08] dark:bg-white/[0.035] dark:shadow-none">
          <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-emerald-400/10 blur-2xl" />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              </span>
              {readiness}
            </span>
            <p className="mt-3 text-[12px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
              {readout.title}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              {readout.detail}
            </p>
          </div>
        </section>

        <form
          onSubmit={(event) => {
            void handleSave(event);
          }}
          className="space-y-3.5 rounded-2xl border border-black/[0.06] bg-white p-3.5 shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)] dark:border-white/[0.08] dark:bg-white/[0.035] dark:shadow-none"
        >
          <fieldset>
            <legend className={labelClass}>Default web AI</legend>
            <div role="radiogroup" aria-label="Default web AI" className="grid grid-cols-4 gap-1.5">
              {WEB_AI_TARGETS.map((target) => {
                const active = settings.webAiTarget === target.id;
                return (
                  <label
                    key={target.id}
                    className={`relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-1 py-2 transition ${
                      active
                        ? "border-emerald-500/50 bg-emerald-50 ring-1 ring-emerald-500/20 dark:border-emerald-400/40 dark:bg-emerald-400/[0.08] dark:ring-emerald-400/20"
                        : "border-black/[0.07] bg-[#fafafa] hover:border-black/15 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20"
                    }`}
                  >
                    <input
                      type="radio"
                      name="webAiTarget"
                      value={target.id}
                      checked={active}
                      onChange={() => update("webAiTarget", target.id)}
                      className="sr-only"
                    />
                    {active ? (
                      <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                    ) : null}
                    <WebAiIcon id={target.id} />
                    <span
                      className={`text-[9px] font-medium ${
                        active ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {target.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Field
            label="Default native language"
            htmlFor="nativeLang"
            hint="Explanations and decoded context use this language."
          >
            <input
              id="nativeLang"
              name="nativeLang"
              type="text"
              list="tc-language-suggestions"
              className={inputClass}
              placeholder="Simplified Chinese"
              value={settings.nativeLang}
              onChange={(event) => update("nativeLang", event.target.value)}
            />
            <datalist id="tc-language-suggestions">
              {LANGUAGE_SUGGESTIONS.map((language) => (
                <option key={language} value={language} />
              ))}
            </datalist>
          </Field>

          <Field
            label="Creator persona bio"
            htmlFor="personaBio"
            hint="Background or voice notes. Used to stay in character, never to invent facts."
          >
            <textarea
              id="personaBio"
              name="personaBio"
              rows={3}
              className={`${inputClass} resize-y leading-relaxed`}
              placeholder="Indie developer in Shanghai building a note-taking tool. Plain, slightly self-deprecating English."
              value={settings.personaBio}
              onChange={(event) => update("personaBio", event.target.value)}
            />
          </Field>

          <div className="overflow-hidden rounded-xl border border-black/[0.07] dark:border-white/10">
            <button
              type="button"
              aria-expanded={advancedOpen}
              aria-controls="tc-advanced-settings"
              onClick={() => setAdvancedOpen((open) => !open)}
              className="flex w-full items-center justify-between gap-2 bg-[#fafafa] px-3 py-2.5 text-left transition hover:bg-black/[0.02] dark:bg-white/[0.02] dark:hover:bg-white/[0.05]"
            >
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Advanced{" "}
                <span className="text-slate-400 dark:text-slate-500">
                  (use your own model or API)
                </span>
              </span>
              <span
                className={`text-[10px] text-slate-400 transition-transform duration-200 ${
                  advancedOpen ? "rotate-90" : ""
                }`}
                aria-hidden="true"
              >
                ▸
              </span>
            </button>

            {advancedOpen ? (
              <div id="tc-advanced-settings" className="space-y-3 border-t border-black/[0.06] p-3 dark:border-white/10">
                <fieldset>
                  <legend className={labelClass}>Engine mode</legend>
                  <div role="radiogroup" aria-label="Engine mode" className="grid gap-1.5">
                    {MODES.map((mode) => {
                      const active = settings.mode === mode.id;
                      return (
                        <label
                          key={mode.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 transition ${
                            active
                              ? "border-emerald-500/40 bg-emerald-50 dark:border-emerald-400/35 dark:bg-emerald-400/[0.07]"
                              : "border-black/[0.07] bg-white hover:border-black/15 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/20"
                          }`}
                        >
                          <input
                            type="radio"
                            name="mode"
                            value={mode.id}
                            checked={active}
                            onChange={() => chooseMode(mode.id)}
                            className="sr-only"
                          />
                          <span
                            className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border ${
                              active
                                ? "border-emerald-500 dark:border-emerald-400"
                                : "border-slate-300 dark:border-slate-600"
                            }`}
                          >
                            {active ? (
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                            ) : null}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                              {mode.title}
                            </span>
                            <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">
                              {mode.detail}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {settings.mode === "zero" ? (
                  <p className="rounded-lg border border-emerald-500/20 bg-emerald-50 px-2.5 py-2 text-[10px] leading-relaxed text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/[0.06] dark:text-emerald-300">
                    No Base URL or API key needed. The built-in model and the web-AI bridge handle
                    everything.
                  </p>
                ) : null}

                {settings.mode === "ollama" ? (
                  <div className="space-y-3">
                    <Field
                      label="Ollama base URL"
                      htmlFor="ollamaBaseUrl"
                      hint="Usually http://localhost:11434/v1. No key needed."
                    >
                      <div className="flex gap-1.5">
                        <input
                          id="ollamaBaseUrl"
                          name="ollamaBaseUrl"
                          type="url"
                          spellCheck={false}
                          autoComplete="off"
                          className={`${inputClass} min-w-0 flex-1`}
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
                          className="shrink-0 rounded-xl border border-emerald-500/30 bg-emerald-50 px-2.5 py-2 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300 dark:hover:bg-emerald-400/15"
                        >
                          {detecting ? "…" : "Detect"}
                        </button>
                      </div>
                    </Field>

                    <Field
                      label="Local model"
                      htmlFor="ollamaModel"
                      hint={
                        ollamaModels.length > 0
                          ? "Detected on this computer. Pick one."
                          : "Detect models, or type a name such as llama3.2:latest."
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
                  </div>
                ) : null}

                {settings.mode === "custom" ? (
                  <div className="space-y-3">
                    <Field
                      label="Base URL"
                      htmlFor="baseUrl"
                      hint="Any OpenAI-compatible endpoint; /chat/completions is appended."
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
                      label="API key"
                      htmlFor="apiKey"
                      hint="Stored only in chrome.storage.local and sent only to your endpoint."
                    >
                      <div className="relative">
                        <input
                          id="apiKey"
                          name="apiKey"
                          type={showKey ? "text" : "password"}
                          spellCheck={false}
                          autoComplete="off"
                          className={`${inputClass} pr-14 font-mono`}
                          placeholder="sk-…"
                          value={settings.apiKey}
                          onChange={(event) => update("apiKey", event.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey((visible) => !visible)}
                          className="absolute inset-y-0 right-0 rounded-r-xl px-2.5 text-[10px] font-medium text-slate-400 transition hover:text-emerald-600 dark:hover:text-emerald-300"
                          aria-label={showKey ? "Hide API key" : "Show API key"}
                        >
                          {showKey ? "Hide" : "Show"}
                        </button>
                      </div>
                    </Field>

                    <Field label="Model" htmlFor="model">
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
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-black/10 bg-[#fafafa] px-3 py-2 text-[11px] font-medium text-slate-700 transition hover:bg-black/[0.03] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                    >
                      {testing ? (
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-400 border-t-emerald-500" />
                      ) : null}
                      {testing ? "Testing…" : "Test connection"}
                    </button>
                    {testResult ? (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Probe reply:{" "}
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {testResult.reply}
                        </span>
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {feedback ? (
            <div
              role={feedback.kind === "error" ? "alert" : "status"}
              className={`rounded-xl border px-2.5 py-2 text-[10.5px] leading-relaxed ${
                feedback.kind === "success"
                  ? "border-emerald-500/25 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200"
                  : "border-rose-500/25 bg-rose-50 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
              }`}
            >
              <p className="font-semibold">{feedback.title}</p>
              {feedback.detail ? (
                <p className="mt-0.5 break-words opacity-90">{feedback.detail}</p>
              ) : null}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-3 py-2.5 text-[12px] font-semibold text-[#04121b] shadow-lg shadow-emerald-500/20 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#04121b]/30 border-t-[#04121b]" />
            ) : null}
            {saving ? "Saving…" : "Save settings"}
          </button>
        </form>

        <footer className="flex items-center justify-between px-0.5 text-[9.5px] text-slate-500 dark:text-slate-500">
          <span>
            Drawer <kbd className="rounded border border-black/10 bg-white px-1 py-0.5 font-sans text-[9px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">⌥⇧T</kbd>
          </span>
          <button
            type="button"
            onClick={() => {
              void browser.runtime.openOptionsPage();
            }}
            className="font-medium text-emerald-700 transition hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            Full settings →
          </button>
        </footer>
      </div>
    </div>
  );
}
