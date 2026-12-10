import {
  LANGUAGES,
  UI_LANGUAGES,
  detectLanguage,
  languageNativeName,
  platformRules,
  type OllamaModel,
  type TranscreateTone,
} from "@transcreate/core";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { browser } from "wxt/browser";
import { copyText } from "../lib/clipboard";
import type {
  BrowserAiDownloadState,
  EngineStatus,
  LocalModelStatus,
  LocalModelTestResult,
} from "../lib/engine-contract";
import { planSilentEngines, type SilentEngineId } from "../lib/engine-router";
import { systemLanguageTag, useI18n } from "../lib/i18n";
import {
  LOCAL_MODEL_PRESETS,
  deviceRuntimeLabel,
  presetModelId,
  trimModelOutput,
} from "../lib/local-model";
import { describeError, sendBackground, type BackgroundError } from "../lib/messaging";
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  activeProfile,
  hasConfiguredKey,
  loadSettings,
  newProfileId,
  type ExtensionSettings,
} from "../lib/settings";
import {
  EXTENSION_SHORTCUTS_URL,
  isSettingsSection,
  openOptionsPage,
  SETTINGS_SECTION_KEY,
  takeSettingsSection,
} from "../lib/navigation";
import { parseShortcut, shortcutErrorKey, isValidShortcut } from "../lib/shortcut";
import {
  createTriggerRule,
  hasDuplicateTrigger,
  isValidTriggerToken,
  type TriggerPlatform,
  type TriggerRule,
  type TriggerTone,
} from "../lib/triggers";
import { LanguageSelect } from "./LanguageSelect";

interface SettingsPageProps {
  variant: "popup" | "options";
}

interface Feedback {
  kind: "success" | "error";
  title: string;
  detail?: string;
}

interface ProfileDraft {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

const inputClass =
  "w-full rounded-xl border border-white/10 bg-ink-900 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/15";

const smallInputClass =
  "w-full rounded-lg border border-white/10 bg-ink-900 px-2 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-600 outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/15";

const labelClass =
  "mb-1.5 block text-[10.5px] font-medium uppercase tracking-[0.14em] text-slate-400";

const cardClass =
  "rounded-2xl border border-white/10 bg-white/[0.03] p-4 shadow-2xl shadow-black/30";

const TONES: TranscreateTone[] = ["casual", "technical", "storytelling"];
const TRIGGER_TONES: TriggerTone[] = ["default", ...TONES];
const TRIGGER_PLATFORMS: TriggerPlatform[] = ["auto", "reddit", "x", "producthunt"];

const ENGINE_LABEL: Record<SilentEngineId, "custom" | "ollama" | "browserAi" | "localModel"> = {
  custom: "custom",
  ollama: "ollama",
  "browser-ai": "browserAi",
  "local-model": "localModel",
};

function feedbackText(error: BackgroundError): string {
  const detail = error.details?.trim();
  return detail ? `${describeError(error)} — ${detail}` : describeError(error);
}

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
      <label htmlFor={htmlFor} className={labelClass}>
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">{hint}</p> : null}
    </div>
  );
}

function SectionCard({
  id,
  index,
  title,
  hint,
  children,
}: {
  id?: string;
  index: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`${cardClass} scroll-mt-6`}>
      <header className="mb-3 flex items-start gap-2.5">
        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-cyan-400/25 bg-cyan-400/10 text-[10px] font-bold text-cyan-200">
          {index}
        </span>
        <div>
          <h2 className="text-[13px] font-semibold tracking-tight text-white">{title}</h2>
          {hint ? <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">{hint}</p> : null}
        </div>
      </header>
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

function StatusDot({ tone }: { tone: "ready" | "partial" | "off" }) {
  const color =
    tone === "ready" ? "bg-emerald-400" : tone === "partial" ? "bg-amber-400" : "bg-slate-600";
  return <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${color}`} />;
}

function EngineCard({
  index,
  title,
  hint,
  status,
  tone,
  children,
}: {
  index: number;
  title: string;
  hint: string;
  status: string;
  tone: "ready" | "partial" | "off";
  children?: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border border-cyan-400/25 bg-cyan-400/10 text-[9px] font-bold text-cyan-200">
            {index}
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-slate-200">{title}</p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">{hint}</p>
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9.5px] text-slate-300">
          <StatusDot tone={tone} />
          {status}
        </span>
      </div>
      {children}
    </section>
  );
}

export default function SettingsPage({ variant }: SettingsPageProps) {
  const { t, locale, systemLocale, previewLocale } = useI18n();

  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detectingBuiltIn, setDetectingBuiltIn] = useState(false);
  const [testingProfileId, setTestingProfileId] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [shortcutCopied, setShortcutCopied] = useState(false);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([]);
  const [download, setDownload] = useState<BrowserAiDownloadState>({
    status: "idle",
    progress: 0,
  });
  const [localStatus, setLocalStatus] = useState<LocalModelStatus>({
    supported: false,
    downloaded: false,
    modelId: DEFAULT_SETTINGS.localModelId,
  });
  const [localDownloading, setLocalDownloading] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [localTest, setLocalTest] = useState<{
    running: boolean;
    result?: LocalModelTestResult;
    error?: string;
  }>({ running: false });
  const [shortcutInput, setShortcutInput] = useState(DEFAULT_SETTINGS.shortcut);
  const [newTrigger, setNewTrigger] = useState("");
  const [triggerError, setTriggerError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProfileDraft>({
    id: "",
    name: "",
    baseUrl: DEFAULT_PROFILE.baseUrl,
    apiKey: "",
    model: DEFAULT_PROFILE.model,
  });

  /** The options page's own scroll container; the document itself never scrolls. */
  const optionsScrollRef = useRef<HTMLDivElement | null>(null);
  const shortcutCopyTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shortcutCopyTimer.current !== null) {
        window.clearTimeout(shortcutCopyTimer.current);
      }
    };
  }, []);

  function applyDraft(profile: {
    id: string;
    name: string;
    baseUrl: string;
    apiKey: string;
    model: string;
  }) {
    setDraft(profile);
    setEditingId(profile.id);
  }

  function displayProfileName(profile: { id: string; name: string }): string {
    if (profile.name.trim()) {
      return profile.name;
    }
    return profile.id === DEFAULT_PROFILE.id
      ? t("settings.profiles.defaultName")
      : t("settings.profiles.unnamed");
  }

  function withDraft(base: ExtensionSettings): ExtensionSettings {
    const id = editingId ?? base.activeProfileId;
    if (!id) {
      return base;
    }
    const merged = {
      id,
      name: draft.name.trim(),
      baseUrl: draft.baseUrl.trim() || DEFAULT_PROFILE.baseUrl,
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim() || DEFAULT_PROFILE.model,
    };
    return {
      ...base,
      apiProfiles: base.apiProfiles.map((profile) => (profile.id === id ? merged : profile)),
    };
  }

  async function refreshStatus() {
    const [statusResponse, downloadResponse, localResponse] = await Promise.all([
      sendBackground({ type: "engines:status" }),
      sendBackground({ type: "browserai:download-status" }),
      sendBackground({ type: "localmodel:status" }),
    ]);
    if (statusResponse.ok) {
      setEngineStatus(statusResponse.data);
      if (statusResponse.data.ollamaReachable) {
        const names = statusResponse.data.ollamaModels;
        setOllamaModels((current) =>
          current.length > 0 ? current : names.map((name) => ({ name })),
        );
      }
      setLocalStatus(statusResponse.data.localModel);
    }
    if (downloadResponse.ok) {
      setDownload(downloadResponse.data);
    }
    if (localResponse.ok) {
      setLocalStatus(localResponse.data);
    }
  }

  useEffect(() => {
    let active = true;
    loadSettings()
      .then((loaded) => {
        if (!active) {
          return;
        }
        setSettings(loaded);
        setShortcutInput(loaded.shortcut);
        const profile = activeProfile(loaded) ?? loaded.apiProfiles[0];
        if (profile) {
          applyDraft(profile);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setFeedback({
            kind: "error",
            title: t("error.loadSettings"),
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

  useEffect(() => {
    document.title = `${t("app.name")} — ${t("common.settings")}`;
    document.documentElement.lang = locale;
  }, [t, locale]);

  // The options shell owns the only scroll container; the document root itself
  // never scrolls. Reset that container (and any restored document offset)
  // whenever loading finishes, so the top bar is fully visible on first paint.
  useEffect(() => {
    if (variant !== "options") {
      return;
    }
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (optionsScrollRef.current) {
      optionsScrollRef.current.scrollTop = 0;
    }
  }, [variant, loading]);

  useEffect(() => {
    if (loading) {
      return;
    }

    const scrollToSection = (section: string) => {
      document
        .getElementById(`tc-section-${section}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    let active = true;
    void takeSettingsSection().then((section) => {
      if (active && section) {
        scrollToSection(section);
      }
    });

    const onChanged = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string,
    ): void => {
      if (areaName !== "local") {
        return;
      }
      const change = changes[SETTINGS_SECTION_KEY];
      if (change && isSettingsSection(change.newValue)) {
        scrollToSection(change.newValue);
        void browser.storage.local.remove(SETTINGS_SECTION_KEY);
      }
    };
    browser.storage.onChanged.addListener(onChanged);

    return () => {
      active = false;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, [loading]);

  useEffect(() => {
    if (download.status !== "downloading") {
      return;
    }
    const timer = window.setInterval(() => {
      void (async () => {
        const response = await sendBackground({ type: "browserai:download-status" });
        if (!response.ok) {
          return;
        }
        setDownload(response.data);
        if (response.data.status !== "downloading") {
          void refreshStatus();
        }
      })();
    }, 700);
    return () => window.clearInterval(timer);
  }, [download.status]);

  useEffect(() => {
    const busy =
      localDownloading ||
      localTest.running ||
      localStatus.progress?.status === "downloading" ||
      localStatus.progress?.status === "loading";
    if (!busy) {
      return;
    }
    const timer = window.setInterval(() => {
      void (async () => {
        const response = await sendBackground({ type: "localmodel:status" });
        if (!response.ok) {
          return;
        }
        setLocalStatus(response.data);
        if (response.data.downloaded) {
          setLocalDownloading(false);
        }
      })();
    }, 900);
    return () => window.clearInterval(timer);
  }, [localDownloading, localTest.running, localStatus.progress?.status]);

  function update<K extends keyof ExtensionSettings>(key: K, value: ExtensionSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setFeedback(null);
    setSaveState("idle");
  }

  async function persist(patch: Partial<ExtensionSettings>): Promise<boolean> {
    setSaveState("saving");
    const response = await sendBackground({ type: "settings:save", settings: patch });
    if (!response.ok) {
      setSaveState("error");
      setFeedback({
        kind: "error",
        title: t("error.couldNotSave"),
        detail: feedbackText(response.error),
      });
      return false;
    }
    setSettings(response.data);
    setShortcutInput(response.data.shortcut);
    setSaveState("saved");
    return true;
  }

  async function copyShortcutsLink() {
    const copied = await copyText(EXTENSION_SHORTCUTS_URL);
    if (!copied) {
      setFeedback({
        kind: "error",
        title: t("error.couldNotSave"),
        detail: EXTENSION_SHORTCUTS_URL,
      });
      return;
    }
    setShortcutCopied(true);
    if (shortcutCopyTimer.current !== null) {
      window.clearTimeout(shortcutCopyTimer.current);
    }
    shortcutCopyTimer.current = window.setTimeout(() => setShortcutCopied(false), 1_600);
  }

  async function detectBrowserAi() {
    setDetectingBuiltIn(true);
    setFeedback(null);
    await refreshStatus();
    setDetectingBuiltIn(false);
  }

  async function detectOllamaModels(baseUrl: string) {
    setDetecting(true);
    setFeedback(null);

    const response = await sendBackground({ type: "ollama:models", baseUrl });
    setDetecting(false);

    if (!response.ok) {
      setOllamaModels([]);
      setFeedback({
        kind: "error",
        title: t("error.ollamaNotDetected"),
        detail: feedbackText(response.error),
      });
      return;
    }

    setOllamaModels(response.data.models);
    if (response.data.models.length === 0) {
      setFeedback({
        kind: "error",
        title: t("error.ollamaNoModels"),
        detail: t("error.ollamaNoModelsDetail"),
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
      title: t("success.ollamaFound", { count: names.length }),
      detail: t("success.ollamaFoundDetail"),
    });
    void refreshStatus();
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    if (!isValidShortcut(shortcutInput)) {
      const parsed = parseShortcut(shortcutInput);
      setFeedback({
        kind: "error",
        title: t("settings.shortcutNotSaved"),
        detail: parsed.ok ? undefined : t(shortcutErrorKey(parsed.error)),
      });
      return;
    }

    const invalidTrigger = settings.triggers.find((rule) => !isValidTriggerToken(rule.token));
    if (invalidTrigger) {
      setFeedback({ kind: "error", title: t("settings.triggerInvalid") });
      return;
    }
    const tokens = settings.triggers.map((rule) => rule.token.trim());
    if (new Set(tokens).size !== tokens.length) {
      setFeedback({ kind: "error", title: t("settings.triggerDuplicate") });
      return;
    }

    setSaving(true);
    const next = withDraft({ ...settings, shortcut: shortcutInput });
    const saved = await persist(next);
    setSaving(false);

    if (saved) {
      setFeedback({ kind: "success", title: t("success.savedTitle"), detail: t("success.savedDetail") });
      void refreshStatus();
    }
  }

  async function startDownload() {
    setFeedback(null);
    const response = await sendBackground({ type: "browserai:download" });
    if (response.ok) {
      setDownload(response.data);
      if (response.data.status === "error") {
        setFeedback({
          kind: "error",
          title: t("settings.builtIn.failed"),
          detail: response.data.message,
        });
      }
    }
  }

  async function downloadLocal() {
    setLocalDownloading(true);
    setFeedback(null);
    const response = await sendBackground({ type: "localmodel:download" });
    if (!response.ok) {
      setLocalDownloading(false);
      setFeedback({
        kind: "error",
        title: t("settings.localModel.failed", { message: describeError(response.error) }),
      });
      return;
    }
    setLocalStatus(response.data);
    if (!response.data.downloaded) {
      setLocalDownloading(false);
      setFeedback({
        kind: "error",
        title: t("settings.localModel.failed", {
          message: response.data.message ?? t("settings.engineUnavailable"),
        }),
      });
    }
  }

  async function testLocalInference() {
    setLocalTest({ running: true });
    setFeedback(null);
    const response = await sendBackground({ type: "localmodel:test" });
    if (!response.ok) {
      setLocalTest({
        running: false,
        error:
          response.error.kind === "garbled"
            ? t("error.garbledOutput")
            : feedbackText(response.error),
      });
      return;
    }
    setLocalTest({ running: false, result: response.data });
    setLocalStatus((current) => ({
      ...current,
      device: response.data.device,
      dtype: response.data.dtype,
    }));
    void refreshStatus();
  }

  /**
   * Wipe the downloaded weights and the live pipeline. Settings live in
   * chrome.storage, so nothing else is affected and no reload is needed.
   */
  async function clearLocalCache() {
    setClearingCache(true);
    setFeedback(null);
    const response = await sendBackground({ type: "localmodel:clear-cache" });
    setClearingCache(false);

    if (!response.ok) {
      setFeedback({
        kind: "error",
        title: t("settings.localModel.clearCacheFailed", {
          message: feedbackText(response.error),
        }),
      });
      return;
    }

    const { deleted, failed } = response.data;
    // Reset the visible state immediately; the next status poll confirms it.
    setLocalTest({ running: false });
    setLocalStatus((current) => ({
      ...current,
      downloaded: false,
      device: undefined,
      dtype: undefined,
      message: undefined,
      progress: { status: "idle", stage: "idle" },
    }));

    if (failed.length > 0) {
      setFeedback({
        kind: "error",
        title: t("settings.localModel.clearCacheFailed", { message: failed.join("; ") }),
      });
    } else if (deleted.length === 0) {
      setFeedback({ kind: "success", title: t("settings.localModel.clearCacheEmpty") });
    } else {
      setFeedback({
        kind: "success",
        title: t("settings.localModel.clearCacheSuccess"),
        detail: deleted.join(", "),
      });
    }
    void refreshStatus();
  }

  function saveProfileAsNew() {
    const profile = {
      id: newProfileId(),
      name: draft.name.trim(),
      baseUrl: draft.baseUrl.trim() || DEFAULT_PROFILE.baseUrl,
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim() || DEFAULT_PROFILE.model,
    };
    const next: ExtensionSettings = {
      ...settings,
      apiProfiles: [...settings.apiProfiles, profile],
      activeProfileId: profile.id,
    };
    applyDraft(profile);
    void persist({ apiProfiles: next.apiProfiles, activeProfileId: profile.id }).then((ok) => {
      if (ok) {
        setFeedback({ kind: "success", title: t("success.savedTitle") });
      }
    });
  }

  function saveProfileChanges() {
    const profile = {
      id: editingId ?? newProfileId(),
      name: draft.name.trim(),
      baseUrl: draft.baseUrl.trim() || DEFAULT_PROFILE.baseUrl,
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim() || DEFAULT_PROFILE.model,
    };
    const exists = settings.apiProfiles.some((candidate) => candidate.id === profile.id);
    const profiles = exists
      ? settings.apiProfiles.map((candidate) => (candidate.id === profile.id ? profile : candidate))
      : [...settings.apiProfiles, profile];
    applyDraft(profile);
    void persist({ apiProfiles: profiles, activeProfileId: profile.id }).then((ok) => {
      if (ok) {
        setFeedback({ kind: "success", title: t("success.savedTitle") });
      }
    });
  }

  function useProfile(profile: ExtensionSettings["apiProfiles"][number]) {
    applyDraft(profile);
    void persist({ activeProfileId: profile.id });
  }

  function deleteProfile(profile: ExtensionSettings["apiProfiles"][number]) {
    const remaining = settings.apiProfiles.filter((candidate) => candidate.id !== profile.id);
    const profiles = remaining.length > 0 ? remaining : [DEFAULT_PROFILE];
    const activeProfileId =
      settings.activeProfileId === profile.id ? profiles[0]!.id : settings.activeProfileId;
    const nextActive = profiles.find((candidate) => candidate.id === activeProfileId) ?? profiles[0]!;
    applyDraft(nextActive);
    void persist({ apiProfiles: profiles, activeProfileId });
  }

  async function testProfile(candidate?: ExtensionSettings["apiProfiles"][number]) {
    const profile = candidate ?? activeProfile(settings);
    if (!profile) {
      return;
    }
    setTestingProfileId(profile.id);
    setFeedback(null);

    const response = await sendBackground({
      type: "llm:test",
      config: {
        baseUrl: profile.baseUrl,
        apiKey: profile.apiKey,
        model: profile.model,
      },
    });
    setTestingProfileId(null);

    if (response.ok) {
      setFeedback({
        kind: "success",
        title: t("success.connectionTitle"),
        detail: t("success.connectionDetail", {
          model: response.data.model,
          latency: response.data.latencyMs,
          reply: response.data.reply,
        }),
      });
    } else {
      setFeedback({
        kind: "error",
        title: t("error.connectionFailed"),
        detail: feedbackText(response.error),
      });
    }
  }

  function updateTrigger(id: string, patch: Partial<TriggerRule>) {
    update(
      "triggers",
      settings.triggers.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
    );
  }

  function addTrigger() {
    const token = newTrigger.trim();
    if (!isValidTriggerToken(token)) {
      setTriggerError(t("settings.triggerInvalid"));
      return;
    }
    if (hasDuplicateTrigger(settings.triggers, token)) {
      setTriggerError(t("settings.triggerDuplicate"));
      return;
    }
    update("triggers", [...settings.triggers, createTriggerRule(token)]);
    setNewTrigger("");
    setTriggerError(null);
  }

  function deleteTrigger(id: string) {
    update(
      "triggers",
      settings.triggers.filter((rule) => rule.id !== id),
    );
  }

  const configured = hasConfiguredKey(settings);
  const shortcutParsed = parseShortcut(shortcutInput);
  const shortcutError = shortcutParsed.ok ? null : t(shortcutErrorKey(shortcutParsed.error));
  const enginesAvailable = engineStatus
    ? planSilentEngines({
        custom: engineStatus.customConfigured,
        ollama: engineStatus.ollamaReachable,
        browserAi: engineStatus.browserAi === "available",
        localModel: engineStatus.localModel.supported,
      })
    : [];
  const primaryEngine = enginesAvailable[0];

  const modeBadge = configured
    ? { text: t("settings.headerKeyConfigured"), tone: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300", dot: "bg-emerald-400" }
    : primaryEngine === "ollama" || primaryEngine === "browser-ai" || primaryEngine === "local-model"
      ? { text: t("settings.headerLocalNoKey"), tone: "border-cyan-400/25 bg-cyan-400/10 text-cyan-300", dot: "bg-cyan-400" }
      : { text: t("settings.headerNoKeyNeeded"), tone: "border-amber-400/25 bg-amber-400/10 text-amber-300", dot: "bg-amber-400" };

  const systemLabel = languageNativeName(detectLanguage(systemLanguageTag()));
  const systemUiLabel =
    UI_LANGUAGES.find((language) => language.code === systemLocale)?.nativeName ?? "English";

  const nativeOptions = [
    {
      value: "auto",
      nativeName: t("language.auto"),
      hint: t("language.systemHint", { language: systemLabel }),
    },
    ...LANGUAGES.map((language) => ({
      value: language.code,
      nativeName: language.nativeName,
      englishName: language.englishName,
    })),
  ];

  const uiOptions = [
    {
      value: "auto",
      nativeName: t("language.auto"),
      hint: t("language.systemHint", { language: systemUiLabel }),
    },
    ...UI_LANGUAGES.map((language) => ({
      value: language.code,
      nativeName: language.nativeName,
      englishName: language.englishName,
    })),
  ];

  const targetOptions = [
    { value: "auto", label: t("settings.targetLanguageAuto") },
    ...LANGUAGES.map((language) => ({
      value: language.code,
      label: `${language.nativeName} · ${language.englishName}`,
    })),
  ];

  const localProgress = localStatus.progress;
  const localPercent =
    typeof localProgress?.percent === "number" ? Math.round(localProgress.percent) : undefined;

  if (loading) {
    return (
      <div
        className={
          variant === "popup"
            ? "grid w-[400px] place-items-center p-10 text-sm text-slate-400"
            : "grid min-h-dvh place-items-center bg-ink-950 text-sm text-slate-400"
        }
      >
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
          {t("common.loading")}
        </span>
      </div>
    );
  }

  const isOptions = variant === "options";

  // Rendered as the options page's non-scrolling top bar, or inside the popup's
  // own column. The top bar is a flex sibling of the only scroller, so it can
  // never be pushed under the window edge or clipped by a restored offset.
  const headerBar = (
    <header
      className={`flex items-start justify-between gap-3 ${
        isOptions ? "mx-auto w-full max-w-3xl" : ""
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-cyan-300 to-emerald-400 text-[13px] font-black tracking-tight text-ink-950 shadow-lg shadow-cyan-500/20">
          TC
        </div>
        <div>
          <h1 className="text-[15px] font-semibold tracking-tight text-white">{t("app.name")}</h1>
          <p className="text-[11px] text-slate-400">{t("settings.subtitle")}</p>
        </div>
      </div>
      <span
        className={`mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${modeBadge.tone}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${modeBadge.dot}`} />
        {modeBadge.text}
      </span>
    </header>
  );

  return (
    <div
      className={
        variant === "popup"
          ? "w-[400px] bg-ink-950"
          : "tc-options-shell w-full bg-ink-950 text-slate-100"
      }
    >
      {isOptions ? <div className="tc-options-topbar">{headerBar}</div> : null}

      <div
        ref={isOptions ? optionsScrollRef : undefined}
        className={isOptions ? "tc-options-scroll" : "p-5"}
      >
        <div className={isOptions ? "mx-auto w-full max-w-3xl px-6 pb-6" : undefined}>
          {isOptions ? null : headerBar}

          <form
          onSubmit={(event) => {
            void handleSave(event);
          }}
          className="mt-5 space-y-4"
        >
          <SectionCard
            id="tc-section-language"
            index={1}
            title={t("settings.sectionLanguage")}
            hint={t("settings.sectionLanguageHint")}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className={labelClass}>{t("settings.uiLanguage")}</span>
                <LanguageSelect
                  value={settings.uiLanguage}
                  options={uiOptions}
                  ariaLabel={t("settings.uiLanguage")}
                  searchPlaceholder={t("language.search")}
                  emptyLabel={t("language.noResults")}
                  tone="dark"
                  onChange={(value) => {
                    const preference = value as ExtensionSettings["uiLanguage"];
                    update("uiLanguage", preference);
                    previewLocale(preference);
                  }}
                />
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
                  {t("settings.uiLanguageHint")}
                </p>
              </div>

              <div>
                <span className={labelClass}>{t("settings.nativeLanguage")}</span>
                <LanguageSelect
                  value={settings.nativeLang}
                  options={nativeOptions}
                  ariaLabel={t("settings.nativeLanguage")}
                  searchPlaceholder={t("language.search")}
                  emptyLabel={t("language.noResults")}
                  tone="dark"
                  onChange={(value) => update("nativeLang", value as ExtensionSettings["nativeLang"])}
                />
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
                  {t("settings.nativeLanguageHint")}
                </p>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            id="tc-section-engines"
            index={2}
            title={t("settings.sectionEngines")}
            hint={t("settings.sectionEnginesHint")}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-slate-400">
                {t("settings.engineOrder")}
              </p>
              <button
                type="button"
                onClick={() => {
                  void refreshStatus();
                }}
                className="rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10"
              >
                {t("common.retry")}
              </button>
            </div>

            <EngineCard
              index={1}
              title={t("settings.engineCustom")}
              hint={t("settings.engineCustomHint")}
              status={configured ? t("settings.engineReady") : t("settings.engineNotConfigured")}
              tone={configured ? "ready" : "off"}
            >
              <div className="space-y-3">
                {settings.apiProfiles.length === 0 ? (
                  <p className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2 text-[10.5px] text-slate-500">
                    {t("settings.profiles.empty")}
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {settings.apiProfiles.map((profile) => {
                      const active = profile.id === settings.activeProfileId;
                      return (
                        <li
                          key={profile.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition ${
                            active
                              ? "border-emerald-400/30 bg-emerald-400/[0.06]"
                              : "border-white/10 bg-white/[0.02]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => useProfile(profile)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[11.5px] font-semibold text-slate-100">
                                {displayProfileName(profile)}
                              </span>
                              {active ? (
                                <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 text-[8.5px] font-medium text-emerald-300">
                                  {t("common.active")}
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                              {profile.model || DEFAULT_PROFILE.model} · {profile.baseUrl || DEFAULT_PROFILE.baseUrl}
                            </span>
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            {active ? null : (
                              <button
                                type="button"
                                onClick={() => useProfile(profile)}
                                className="rounded-lg border border-white/10 px-1.5 py-1 text-[9.5px] text-slate-300 transition hover:bg-white/10"
                              >
                                {t("common.use")}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                void testProfile(profile);
                              }}
                              disabled={testingProfileId !== null}
                              className="rounded-lg border border-white/10 px-1.5 py-1 text-[9.5px] text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
                            >
                              {testingProfileId === profile.id ? "…" : t("common.test")}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteProfile(profile)}
                              className="rounded-lg border border-rose-400/20 px-1.5 py-1 text-[9.5px] text-rose-300 transition hover:bg-rose-400/10"
                            >
                              {t("common.delete")}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("settings.profiles.name")} htmlFor="profileName">
                    <input
                      id="profileName"
                      name="profileName"
                      type="text"
                      autoComplete="off"
                      className={inputClass}
                      placeholder={t("settings.profiles.namePlaceholder")}
                      value={draft.name}
                      onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                    />
                  </Field>

                  <Field label={t("settings.profiles.model")} htmlFor="profileModel">
                    <input
                      id="profileModel"
                      name="profileModel"
                      type="text"
                      spellCheck={false}
                      autoComplete="off"
                      className={inputClass}
                      placeholder={t("settings.profiles.modelPlaceholder")}
                      value={draft.model}
                      onChange={(event) => setDraft((current) => ({ ...current, model: event.target.value }))}
                    />
                  </Field>
                </div>

                <Field
                  label={t("settings.profiles.baseUrl")}
                  htmlFor="profileBaseUrl"
                  hint={t("settings.profiles.baseUrlHint")}
                >
                  <input
                    id="profileBaseUrl"
                    name="profileBaseUrl"
                    type="url"
                    spellCheck={false}
                    autoComplete="off"
                    className={inputClass}
                    placeholder={DEFAULT_PROFILE.baseUrl}
                    value={draft.baseUrl}
                    onChange={(event) => setDraft((current) => ({ ...current, baseUrl: event.target.value }))}
                  />
                </Field>

                <Field
                  label={t("settings.profiles.apiKey")}
                  htmlFor="profileApiKey"
                  hint={t("settings.profiles.apiKeyHint")}
                >
                  <div className="relative">
                    <input
                      id="profileApiKey"
                      name="profileApiKey"
                      type={showKey ? "text" : "password"}
                      spellCheck={false}
                      autoComplete="off"
                      className={`${inputClass} pr-16 font-mono`}
                      placeholder="sk-…"
                      value={draft.apiKey}
                      onChange={(event) => setDraft((current) => ({ ...current, apiKey: event.target.value }))}
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((visible) => !visible)}
                      className="absolute inset-y-0 right-0 rounded-r-xl px-3 text-[10.5px] font-medium text-slate-400 transition hover:text-cyan-300"
                      aria-label={showKey ? t("popup.hideKey") : t("popup.showKey")}
                    >
                      {showKey ? t("common.hide") : t("common.show")}
                    </button>
                  </div>
                </Field>

                <p className="text-[10px] text-slate-500">
                  {editingId
                    ? t("settings.profiles.editHint", {
                        name: displayProfileName({ id: editingId, name: draft.name }),
                      })
                    : t("settings.profiles.newHint")}
                </p>

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={saveProfileChanges}
                    className="inline-flex items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2.5 text-[11.5px] font-semibold text-cyan-100 transition hover:bg-cyan-400/15"
                  >
                    {t("settings.profiles.saveProfile")}
                  </button>
                  <button
                    type="button"
                    onClick={saveProfileAsNew}
                    className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[11.5px] font-medium text-slate-200 transition hover:bg-white/[0.08]"
                  >
                    {t("settings.profiles.saveNew")}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void testProfile();
                    }}
                    disabled={testingProfileId !== null}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-[11.5px] font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {testingProfileId !== null ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-500 border-t-cyan-300" />
                    ) : null}
                    {testingProfileId !== null ? t("common.testing") : t("settings.profiles.testActive")}
                  </button>
                  <p className="text-[9.5px] text-slate-500">{t("settings.profiles.testHint")}</p>
                </div>
              </div>
            </EngineCard>

            <EngineCard
              index={2}
              title={t("settings.engineOllama")}
              hint={t("settings.engineOllamaHint")}
              status={
                engineStatus
                  ? engineStatus.ollamaReachable
                    ? t("settings.engineReady")
                    : t("settings.engineUnavailable")
                  : t("settings.engineChecking")
              }
              tone={engineStatus?.ollamaReachable ? "ready" : "off"}
            >
              <Field
                label={t("settings.ollama.baseUrl")}
                htmlFor="ollamaBaseUrl"
                hint={t("settings.ollama.baseUrlHint")}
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
                    {detecting ? t("common.detecting") : t("common.detect")}
                  </button>
                </div>
              </Field>

              <Field
                label={t("settings.ollama.model")}
                htmlFor="ollamaModel"
                hint={
                  ollamaModels.length > 0
                    ? t("settings.ollama.modelDetectedHint")
                    : t("settings.ollama.modelEmptyHint")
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
                    <option value="">{t("settings.ollama.modelChoose")}</option>
                    {settings.ollamaModel &&
                    !ollamaModels.some((model) => model.name === settings.ollamaModel) ? (
                      <option value={settings.ollamaModel}>
                        {t("settings.ollama.modelSaved", { model: settings.ollamaModel })}
                      </option>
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
            </EngineCard>

            <EngineCard
              index={3}
              title={t("settings.engineBuiltIn")}
              hint={t("settings.engineBuiltInHint")}
              status={
                engineStatus
                  ? engineStatus.browserAi === "available"
                    ? t("settings.engineReady")
                    : engineStatus.browserAi === "downloadable" || engineStatus.browserAi === "downloading"
                      ? t("status.downloadable")
                      : t("settings.engineUnavailable")
                  : t("settings.engineChecking")
              }
              tone={engineStatus?.browserAi === "available" ? "ready" : "partial"}
            >
              {download.status === "downloading" ? (
                <div className="space-y-1.5">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-400 transition-all duration-500"
                      style={{ width: `${Math.round(download.progress * 100)}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {t("settings.builtIn.downloading", {
                      percent: Math.round(download.progress * 100),
                    })}
                  </p>
                </div>
              ) : null}

              {download.status === "done" || engineStatus?.browserAi === "available" ? (
                <p className="text-[10.5px] text-emerald-300">{t("settings.builtIn.ready")}</p>
              ) : null}
              {download.status === "error" ? (
                <p className="text-[10.5px] leading-relaxed text-rose-300">
                  {t("settings.builtIn.failed")}
                  {download.message ? ` ${download.message}` : ""}
                </p>
              ) : null}
              {engineStatus?.browserAi === "unavailable" ? (
                <p className="text-[10.5px] text-slate-500">{t("settings.builtIn.unavailable")}</p>
              ) : null}

              {engineStatus?.browserAiMessage ? (
                <p className="text-[10.5px] leading-relaxed text-slate-500">
                  {engineStatus.browserAiMessage}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {engineStatus?.browserAi === "downloadable" ||
                (engineStatus?.browserAi === "unknown" && download.status === "idle") ? (
                  <button
                    type="button"
                    onClick={() => {
                      void startDownload();
                    }}
                    disabled={download.status === "downloading"}
                    className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/15 disabled:opacity-50"
                  >
                    {t("settings.builtIn.startDownload")}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    void detectBrowserAi();
                  }}
                  disabled={detectingBuiltIn}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {detectingBuiltIn ? (
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-cyan-300" />
                  ) : null}
                  {detectingBuiltIn ? t("common.detecting") : t("common.detect")}
                </button>
              </div>
            </EngineCard>

            <EngineCard
              index={4}
              title={t("settings.engineLocal")}
              hint={t("settings.engineLocalHint")}
              status={
                !localStatus.supported
                  ? t("settings.engineUnavailable")
                  : localStatus.downloaded
                    ? t("settings.engineReady")
                    : t("settings.engineNotConfigured")
              }
              tone={!localStatus.supported ? "off" : localStatus.downloaded ? "ready" : "partial"}
            >
              <p className="rounded-lg border border-amber-300/20 bg-amber-300/[0.07] px-2.5 py-2 text-[10.5px] leading-relaxed text-amber-100/90">
                {t("settings.localModel.cacheWarning")}
              </p>

              <p className="text-[10.5px] leading-relaxed text-slate-500">
                {t("settings.localModel.detail")}
              </p>

              <Field
                label={t("settings.localModel.model")}
                htmlFor="localModelId"
                hint={t("settings.localModel.modelHint")}
              >
                <input
                  id="localModelId"
                  name="localModelId"
                  type="text"
                  spellCheck={false}
                  autoComplete="off"
                  className={inputClass}
                  value={settings.localModelId}
                  onChange={(event) => update("localModelId", event.target.value)}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {LOCAL_MODEL_PRESETS.map((preset) => {
                    const active = settings.localModelId.trim() === preset.modelId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => update("localModelId", presetModelId(preset.id))}
                        aria-pressed={active}
                        className={`rounded-full border px-2.5 py-1 text-[10px] font-medium transition ${
                          active
                            ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-100"
                            : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.07]"
                        }`}
                      >
                        {preset.id === "0.5b"
                          ? t("settings.localModel.presetFast")
                          : t("settings.localModel.presetBalanced")}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-slate-500">
                  {t("settings.localModel.quantNote")}
                </p>
              </Field>

              <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${
                    localStatus.downloaded
                      ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                      : "border-white/10 bg-white/5 text-slate-400"
                  }`}
                >
                  <StatusDot tone={localStatus.downloaded ? "ready" : "off"} />
                  {localStatus.downloaded
                    ? t("settings.localModel.downloaded")
                    : t("settings.localModel.notDownloaded")}
                </span>
                {localStatus.device ? (
                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-slate-400">
                    {t("settings.localModel.runtime", {
                      device: deviceRuntimeLabel(localStatus.device, localStatus.dtype),
                    })}
                  </span>
                ) : null}
              </div>

              {localStatus.downloaded && !localTest.result ? (
                <p className="text-[10px] leading-relaxed text-slate-500">
                  {t("settings.localModel.testCacheNote")}
                </p>
              ) : null}

              {localProgress?.status === "downloading" || localProgress?.status === "loading" ? (
                <div className="space-y-1.5">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-400 transition-all duration-500"
                      style={{ width: `${localPercent ?? 8}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {localPercent !== undefined
                      ? t("settings.localModel.downloading", { percent: localPercent })
                      : t("inline.loading")}
                  </p>
                  {localProgress?.device ? (
                    <p className="text-[10px] text-slate-500">
                      {t("settings.localModel.runtime", {
                        device: deviceRuntimeLabel(localProgress.device, localProgress.dtype),
                      })}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {!localStatus.supported ? (
                <p className="text-[10.5px] leading-relaxed text-slate-500">
                  {t("settings.localModel.unsupported")}
                  {localStatus.message ? ` ${localStatus.message}` : ""}
                </p>
              ) : localStatus.message && localProgress?.status === "error" ? (
                <p className="text-[10.5px] leading-relaxed text-rose-300">
                  {t("settings.localModel.failed", { message: localStatus.message })}
                </p>
              ) : null}

              {localStatus.supported ? (
                <button
                  type="button"
                  onClick={() => {
                    void downloadLocal();
                  }}
                  disabled={localDownloading}
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/15 disabled:opacity-50"
                >
                  {localDownloading ? (
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-cyan-200/30 border-t-cyan-200" />
                  ) : null}
                  {localDownloading
                    ? t("inline.loading")
                    : localStatus.downloaded
                      ? t("settings.localModel.downloaded")
                      : t("settings.localModel.download")}
                </button>
              ) : null}

              {localStatus.supported ? (
                <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-[10.5px] leading-relaxed text-slate-500">
                    {t("settings.localModel.testHint")}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void testLocalInference();
                      }}
                      disabled={localTest.running || localDownloading || clearingCache}
                      aria-busy={localTest.running}
                      className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-[11px] font-semibold text-emerald-100 transition hover:bg-emerald-400/15 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {localTest.running ? (
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-emerald-200/30 border-t-emerald-200" />
                      ) : null}
                      {localTest.running
                        ? t("settings.localModel.testing")
                        : t("settings.localModel.test")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void clearLocalCache();
                      }}
                      disabled={clearingCache || localTest.running || localDownloading}
                      aria-busy={clearingCache}
                      className="inline-flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2 text-[11px] font-semibold text-rose-100 transition hover:bg-rose-400/15 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {clearingCache ? (
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-rose-200/30 border-t-rose-200" />
                      ) : null}
                      {t("settings.localModel.clearCache")}
                    </button>
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-500">
                    {t("settings.localModel.clearCacheHint")}
                  </p>

                  {localTest.running ? (
                    <p className="text-[10px] text-slate-500">
                      {localPercent !== undefined
                        ? t("settings.localModel.downloading", { percent: localPercent })
                        : t("inline.loading")}
                    </p>
                  ) : null}

                  {localTest.result ? (
                    <div
                      role="status"
                      className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-emerald-200"
                    >
                      <p className="font-semibold">
                        {t("settings.localModel.testSuccess", {
                          device: deviceRuntimeLabel(
                            localTest.result.device,
                            localTest.result.dtype,
                          ),
                          seconds: (localTest.result.elapsedMs / 1000).toFixed(1),
                        })}
                      </p>
                      {localTest.result.text.trim() ? (
                        <p className="mt-1 break-words">
                          {t("settings.localModel.testOutput", {
                            text: trimModelOutput(localTest.result.text),
                          })}
                        </p>
                      ) : (
                        <p className="mt-1">{t("settings.localModel.testEmpty")}</p>
                      )}
                      {!localTest.result.cachedBefore ? (
                        <p className="mt-1 opacity-80">
                          {t("settings.localModel.testDownloadNote")}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {localTest.error ? (
                    <p
                      role="alert"
                      className="break-words rounded-lg border border-rose-400/25 bg-rose-400/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-rose-200"
                    >
                      {t("settings.localModel.testFailed", { message: localTest.error })}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </EngineCard>
          </SectionCard>

          <SectionCard id="tc-section-persona" index={3} title={t("settings.sectionPersona")}>
            <fieldset>
              <legend className={labelClass}>{t("settings.tone")}</legend>
              <div role="radiogroup" aria-label={t("settings.tone")} className="grid grid-cols-3 gap-1.5">
                {TONES.map((tone) => {
                  const active = settings.defaultTone === tone;
                  return (
                    <label
                      key={tone}
                      className={`cursor-pointer rounded-xl border px-2 py-2 text-center transition ${
                        active
                          ? "border-cyan-400/40 bg-cyan-400/[0.08] text-white"
                          : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20"
                      }`}
                    >
                      <input
                        type="radio"
                        name="defaultTone"
                        value={tone}
                        checked={active}
                        onChange={() => update("defaultTone", tone)}
                        className="sr-only"
                      />
                      <span className="block text-[11px] font-semibold">{t(`tone.${tone}`)}</span>
                      <span className="mt-0.5 block text-[9px] opacity-70">
                        {t(`toneHint.${tone}`)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <Field
              label={t("settings.personaBio")}
              htmlFor="personaBio"
              hint={t("settings.personaHint")}
            >
              <textarea
                id="personaBio"
                name="personaBio"
                rows={3}
                className={`${inputClass} resize-y leading-relaxed`}
                placeholder={t("settings.personaPlaceholder")}
                value={settings.personaBio}
                onChange={(event) => update("personaBio", event.target.value)}
              />
            </Field>

            <div className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
              <div>
                <p className="text-[11.5px] font-semibold text-slate-200">
                  {t("settings.autoInsert")}
                </p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                  {t("settings.autoInsertHint")}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoInsert}
                aria-label={t("settings.autoInsert")}
                onClick={() => update("autoInsert", !settings.autoInsert)}
                className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition ${
                  settings.autoInsert
                    ? "border-emerald-400/40 bg-emerald-400/80"
                    : "border-white/15 bg-white/10"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all ${
                    settings.autoInsert ? "left-[18px]" : "left-0.5"
                  }`}
                />
              </button>
            </div>
          </SectionCard>

          <SectionCard
            id="tc-section-shortcuts"
            index={4}
            title={t("settings.sectionShortcuts")}
            hint={t("settings.sectionShortcutsHint")}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={t("settings.shortcut")}
                htmlFor="inlineShortcut"
                hint={t("settings.shortcutHint")}
              >
                <input
                  id="inlineShortcut"
                  name="inlineShortcut"
                  type="text"
                  spellCheck={false}
                  autoComplete="off"
                  className={`${inputClass} font-mono ${
                    shortcutError ? "border-rose-400/50 focus:border-rose-400/70" : ""
                  }`}
                  value={shortcutInput}
                  onChange={(event) => {
                    setShortcutInput(event.target.value);
                    setFeedback(null);
                  }}
                />
                {shortcutError ? (
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-rose-300">{shortcutError}</p>
                ) : (
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-emerald-300">
                    {shortcutParsed.ok ? shortcutParsed.label : ""}
                  </p>
                )}
              </Field>

              <Field
                label={t("settings.targetLanguage")}
                htmlFor="targetLanguage"
                hint={t("settings.targetLanguageHint")}
              >
                <select
                  id="targetLanguage"
                  name="targetLanguage"
                  className={inputClass}
                  value={settings.targetLang}
                  onChange={(event) =>
                    update("targetLang", event.target.value as ExtensionSettings["targetLang"])
                  }
                >
                  {targetOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="text-[10.5px] leading-relaxed text-slate-500">
                {t("settings.shortcutExternalHint")}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-white/10 bg-ink-900 px-2.5 py-2 font-mono text-[10.5px] text-slate-300">
                  {EXTENSION_SHORTCUTS_URL}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void copyShortcutsLink();
                  }}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-[10px] font-medium text-slate-200 transition hover:bg-white/10"
                >
                  {shortcutCopied ? t("common.copied") : t("common.copy")}
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <p className={labelClass}>{t("settings.triggers")}</p>
                <span className="text-[9.5px] text-slate-500">{t("settings.triggerServer")}</span>
              </div>
              <p className="mb-2 text-[10.5px] leading-relaxed text-slate-500">
                {t("settings.triggersHint")}
              </p>

              <div className="space-y-1.5">
                {settings.triggers.length === 0 ? (
                  <p className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2 text-[10.5px] text-slate-500">
                    {t("settings.triggerAdd")}
                  </p>
                ) : null}
                {settings.triggers.map((rule) => {
                  const tokenValid = isValidTriggerToken(rule.token);
                  return (
                    <div
                      key={rule.id}
                      className="grid grid-cols-1 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] px-2.5 py-2 sm:grid-cols-[1.1fr_1fr_1fr_auto]"
                    >
                      <input
                        aria-label={t("settings.triggerToken")}
                        className={`${smallInputClass} font-mono ${
                          tokenValid ? "" : "border-rose-400/50"
                        }`}
                        value={rule.token}
                        onChange={(event) => updateTrigger(rule.id, { token: event.target.value })}
                      />
                      <select
                        aria-label={t("settings.triggerTone")}
                        className={smallInputClass}
                        value={rule.tone}
                        onChange={(event) =>
                          updateTrigger(rule.id, { tone: event.target.value as TriggerTone })
                        }
                      >
                        {TRIGGER_TONES.map((tone) => (
                          <option key={tone} value={tone}>
                            {tone === "default" ? t("settings.triggerToneDefault") : t(`tone.${tone}`)}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={t("settings.triggerPlatform")}
                        className={smallInputClass}
                        value={rule.platform}
                        onChange={(event) =>
                          updateTrigger(rule.id, {
                            platform: event.target.value as TriggerPlatform,
                          })
                        }
                      >
                        {TRIGGER_PLATFORMS.map((platform) => (
                          <option key={platform} value={platform}>
                            {platform === "auto"
                              ? t("settings.triggerAuto")
                              : platform === "producthunt"
                                ? "Product Hunt"
                                : platform === "reddit"
                                  ? "Reddit"
                                  : "X"}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => deleteTrigger(rule.id)}
                        aria-label={t("settings.triggerDelete")}
                        className="rounded-lg border border-rose-400/20 px-2 py-1.5 text-[10px] text-rose-300 transition hover:bg-rose-400/10"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  aria-label={t("settings.triggerAdd")}
                  className={`${smallInputClass} max-w-[180px] font-mono`}
                  placeholder={t("settings.triggerNewToken")}
                  value={newTrigger}
                  onChange={(event) => {
                    setNewTrigger(event.target.value);
                    setTriggerError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addTrigger();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={addTrigger}
                  className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1.5 text-[10px] font-semibold text-cyan-200 transition hover:bg-cyan-400/15"
                >
                  {t("settings.triggerAdd")}
                </button>
              </div>
              {triggerError ? (
                <p className="mt-1.5 text-[10.5px] text-rose-300">{triggerError}</p>
              ) : null}
            </div>

            <div>
              <p className="mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.14em] text-slate-400">
                {t("settings.supportedSites")}
              </p>
              <ul className="grid gap-1.5 sm:grid-cols-3">
                {platformRules.map((platform) => (
                  <li
                    key={platform.id}
                    className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2"
                  >
                    <p className="text-[11px] font-semibold text-slate-200">{platform.name}</p>
                    <p className="mt-0.5 truncate font-mono text-[9px] text-slate-500">
                      {platform.hostPatterns.join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
                {t("settings.sitesHint")}
              </p>
            </div>
          </SectionCard>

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

          <div className="space-y-2">
            <button
              type="submit"
              disabled={saving || shortcutError !== null}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {(saving || saveState === "saving") ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
              ) : null}
              {saving || saveState === "saving" ? t("common.saving") : t("common.save")}
            </button>
            {saveState !== "idle" ? (
              <p
                role={saveState === "error" ? "alert" : "status"}
                aria-live="polite"
                className={`text-[11px] font-medium ${
                  saveState === "error"
                    ? "text-rose-300"
                    : saveState === "saved"
                      ? "text-emerald-300"
                      : "text-slate-400"
                }`}
              >
                {saveState === "saving"
                  ? t("common.saving")
                  : saveState === "saved"
                    ? t("success.savedTitle")
                    : t("error.couldNotSave")}
              </p>
            ) : null}
          </div>
        </form>

        {variant === "popup" ? (
          <div className="mt-4 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {t("settings.shortcut")}:{" "}
              <kbd className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                {shortcutParsed.ok ? shortcutParsed.label : "Alt+T"}
              </kbd>
            </span>
            <button
              type="button"
              onClick={() => {
                void openOptionsPage();
              }}
              className="font-medium text-cyan-300/80 transition hover:text-cyan-200"
            >
              {t("popup.fullSettings")}
            </button>
          </div>
        ) : null}

        <footer className="mt-5 flex items-center justify-between text-[10px] text-slate-600">
          <span>{t("settings.footerVersion")}</span>
          <span>{t("settings.footerPrivacy")}</span>
        </footer>
        </div>
      </div>
    </div>
  );
}
