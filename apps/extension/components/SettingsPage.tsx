import type { ConnectionTestResult } from "@transcreate/core";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { browser } from "wxt/browser";
import { describeError, sendBackground, type BackgroundError } from "../lib/messaging";
import { DEFAULT_SETTINGS, loadSettings, type ExtensionSettings } from "../lib/settings";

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

export default function SettingsPage({ variant }: SettingsPageProps) {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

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
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof ExtensionSettings>(key: K, value: ExtensionSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setFeedback(null);
    setTestResult(null);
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
          "Your API key lives only in chrome.storage.local. The background worker reads it when you run a transcreation.",
      });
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
    <div className={variant === "popup" ? "w-[400px]" : "min-h-screen w-full"}>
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
              <p className="text-[11px] text-slate-400">Write like a native, not like a translation.</p>
            </div>
          </div>
          <span
            className={`mt-0.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${
              configured
                ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                : "border-amber-400/25 bg-amber-400/10 text-amber-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${configured ? "bg-emerald-400" : "bg-amber-400"}`}
            />
            {configured ? "Key configured" : "Add your key"}
          </span>
        </header>

        <form
          onSubmit={(event) => {
            void handleSave(event);
          }}
          className="mt-5 space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 shadow-2xl shadow-black/40"
        >
          <Field
            label="API Base URL"
            htmlFor="baseUrl"
            hint="Any OpenAI-compatible endpoint. The extension appends /chat/completions."
          >
            <input
              id="baseUrl"
              name="baseUrl"
              type="url"
              required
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
            hint="BYOK. Stored only in chrome.storage.local and sent only to the endpoint above, through the background worker."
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Model Name" htmlFor="model">
              <input
                id="model"
                name="model"
                type="text"
                required
                spellCheck={false}
                autoComplete="off"
                className={inputClass}
                placeholder="gpt-4o-mini"
                value={settings.model}
                onChange={(event) => update("model", event.target.value)}
              />
            </Field>

            <Field label="Default native language" htmlFor="nativeLang">
              <input
                id="nativeLang"
                name="nativeLang"
                type="text"
                required
                className={inputClass}
                placeholder="Simplified Chinese"
                value={settings.nativeLang}
                onChange={(event) => update("nativeLang", event.target.value)}
              />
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

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="submit"
              disabled={saving || testing}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
              ) : null}
              {saving ? "Saving…" : "Save settings"}
            </button>
            <button
              type="button"
              onClick={() => {
                void handleTest();
              }}
              disabled={saving || testing || !configured}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {testing ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-500 border-t-cyan-300" />
              ) : null}
              {testing ? "Testing…" : "Test connection"}
            </button>
          </div>

          {!configured ? (
            <p className="text-[11px] leading-relaxed text-amber-300/80">
              Add an API key to enable transcreation. Nothing is uploaded until you run a request.
            </p>
          ) : null}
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
                title: "Rules, not vibes",
                body: "Reddit, X, and Product Hunt cultures, banned AI clichés, structure, and red flags are encoded as constraints.",
              },
              {
                title: "Your key, your endpoint",
                body: "BYOK. Requests are proxied by the extension's background worker, never sent from the page itself.",
              },
              {
                title: "In the page",
                body: "Select foreign text to decode its vibe, or open the floating drawer to transcreate a draft.",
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
          <span>v0.1.0 · MIT · BYOK</span>
          <span>No analytics. No servers. No accounts.</span>
        </footer>
      </div>
    </div>
  );
}
