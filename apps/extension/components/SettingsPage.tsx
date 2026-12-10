import {
  LANGUAGES,
  UI_LANGUAGES,
  detectLanguage,
  languageNativeName,
  platformRules,
  type OllamaModel,
  type TranscreateTone,
} from "@transcreate/core";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { browser } from "wxt/browser";
import type { BrowserAiDownloadState, EngineStatus } from "../lib/engine-contract";
import { systemLanguageTag, useI18n } from "../lib/i18n";
import { describeError, sendBackground, type BackgroundError } from "../lib/messaging";
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  activeProfile,
  hasConfiguredKey,
  loadSettings,
  newProfileId,
  type EngineMode,
  type ExtensionSettings,
} from "../lib/settings";
import { isSettingsSection, SETTINGS_SECTION_KEY, takeSettingsSection } from "../lib/navigation";
import { LanguageSelect } from "./LanguageSelect";
import { WebAiPicker } from "./WebAiPicker";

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

const labelClass =
  "mb-1.5 block text-[10.5px] font-medium uppercase tracking-[0.14em] text-slate-400";

const cardClass = "rounded-2xl border border-white/10 bg-white/[0.03] p-4 shadow-2xl shadow-black/30";

const TONES: TranscreateTone[] = ["casual", "technical", "storytelling"];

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

export default function SettingsPage({ variant }: SettingsPageProps) {
  const { t, locale, systemLocale, previewLocale } = useI18n();

  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [testingProfileId, setTestingProfileId] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([]);
  const [download, setDownload] = useState<BrowserAiDownloadState>({
    status: "idle",
    progress: 0,
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProfileDraft>({
    id: "",
    name: "",
    baseUrl: DEFAULT_PROFILE.baseUrl,
    apiKey: "",
    model: DEFAULT_PROFILE.model,
  });
  const [shortcutFallback, setShortcutFallback] = useState(false);
  const [shortcutCopied, setShortcutCopied] = useState(false);

  function applyDraft(profile: { id: string; name: string; baseUrl: string; apiKey: string; model: string }) {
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

  /** Fold unsaved profile-form changes into a settings object before saving. */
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
    const [statusResponse, downloadResponse] = await Promise.all([
      sendBackground({ type: "engines:status" }),
      sendBackground({ type: "browserai:download-status" }),
    ]);
    if (statusResponse.ok) {
      setEngineStatus(statusResponse.data);
      // Auto-discovery: the status probe already lists installed Ollama models,
      // so seed the picker without forcing another Detect click.
      if (statusResponse.data.ollamaReachable) {
        const names = statusResponse.data.ollamaModels;
        setOllamaModels((current) =>
          current.length > 0 ? current : names.map((name) => ({ name })),
        );
      }
    }
    if (downloadResponse.ok) {
      setDownload(downloadResponse.data);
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

  // The popup's status/engine pill opens settings with a one-shot section
  // marker; scroll once the form is on screen, then the marker is cleared.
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

    // If the options page is already open, `openOptionsPage()` focuses it
    // without remounting, so watch for the marker instead of only reading it.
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

  // Poll the background download state while the on-device model is fetching.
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

  function update<K extends keyof ExtensionSettings>(key: K, value: ExtensionSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  async function persist(next: ExtensionSettings): Promise<boolean> {
    const response = await sendBackground({ type: "settings:save", settings: next });
    if (!response.ok) {
      setFeedback({ kind: "error", title: t("error.couldNotSave"), detail: feedbackText(response.error) });
      return false;
    }
    setSettings(response.data);
    return true;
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
    setSaving(true);
    setFeedback(null);

    const saved = await persist(withDraft(settings));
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
    void persist(next).then((ok) => {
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
    const next: ExtensionSettings = {
      ...settings,
      apiProfiles: profiles,
      activeProfileId: profile.id,
    };
    applyDraft(profile);
    void persist(next).then((ok) => {
      if (ok) {
        setFeedback({ kind: "success", title: t("success.savedTitle") });
      }
    });
  }

  function useProfile(profile: ExtensionSettings["apiProfiles"][number]) {
    const next = { ...settings, activeProfileId: profile.id };
    applyDraft(profile);
    void persist(next);
  }

  function deleteProfile(profile: ExtensionSettings["apiProfiles"][number]) {
    const remaining = settings.apiProfiles.filter((candidate) => candidate.id !== profile.id);
    const profiles = remaining.length > 0 ? remaining : [DEFAULT_PROFILE];
    const activeProfileId =
      settings.activeProfileId === profile.id ? profiles[0]!.id : settings.activeProfileId;
    const next = { ...settings, apiProfiles: profiles, activeProfileId };
    const nextActive = profiles.find((candidate) => candidate.id === activeProfileId) ?? profiles[0]!;
    applyDraft(nextActive);
    void persist(next);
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

  async function openShortcutSettings() {
    setShortcutFallback(false);
    try {
      await browser.tabs.create({ url: "chrome://extensions/shortcuts" });
    } catch {
      setShortcutFallback(true);
    }
  }

  async function copyShortcutUrl() {
    try {
      await navigator.clipboard.writeText(t("settings.shortcutsUrl"));
      setShortcutCopied(true);
      window.setTimeout(() => setShortcutCopied(false), 1_800);
    } catch {
      setShortcutFallback(true);
    }
  }

  function browserAiBadgeText(status: EngineStatus | null): string {
    if (!status) {
      return t("status.checking");
    }
    switch (status.browserAi) {
      case "available":
        return t("status.available");
      case "downloadable":
        return t("status.downloadable");
      case "downloading":
        return t("status.downloading");
      case "unavailable":
        return t("status.unavailable");
      default:
        return t("status.unknown");
    }
  }

  function browserAiBadgeTone(status: EngineStatus | null): string {
    switch (status?.browserAi) {
      case "available":
        return "border-emerald-400/25 bg-emerald-400/10 text-emerald-300";
      case "downloadable":
      case "downloading":
        return "border-amber-400/25 bg-amber-400/10 text-amber-300";
      case "unavailable":
        return "border-slate-400/20 bg-slate-400/10 text-slate-400";
      default:
        return "border-white/10 bg-white/5 text-slate-400";
    }
  }

  const configured = hasConfiguredKey(settings);
  const modeBadge =
    settings.mode === "custom"
      ? configured
        ? { text: t("settings.headerKeyConfigured"), tone: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300", dot: "bg-emerald-400" }
        : { text: t("settings.headerKeyOptional"), tone: "border-amber-400/25 bg-amber-400/10 text-amber-300", dot: "bg-amber-400" }
      : settings.mode === "ollama"
        ? { text: t("settings.headerLocalNoKey"), tone: "border-cyan-400/25 bg-cyan-400/10 text-cyan-300", dot: "bg-cyan-400" }
        : { text: t("settings.headerNoKeyNeeded"), tone: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300", dot: "bg-emerald-400" };

  const systemLabel = languageNativeName(detectLanguage(systemLanguageTag()));
  const systemUiLabel = UI_LANGUAGES.find((language) => language.code === systemLocale)?.nativeName ?? "English";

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

  if (loading) {
    return (
      <div
        className={
          variant === "popup"
            ? "grid w-[400px] place-items-center p-10 text-sm text-slate-400"
            : "grid min-h-screen place-items-center bg-ink-950 text-sm text-slate-400"
        }
      >
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
          {t("common.loading")}
        </span>
      </div>
    );
  }

  return (
    <div
      className={
        variant === "popup" ? "w-[400px] bg-ink-950" : "min-h-screen w-full bg-ink-950 text-slate-100"
      }
    >
      <div className={variant === "popup" ? "p-5" : "mx-auto w-full max-w-3xl px-6 py-10"}>
        <header className="flex items-start justify-between gap-3">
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
            className={`mt-0.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${modeBadge.tone}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${modeBadge.dot}`} />
            {modeBadge.text}
          </span>
        </header>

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
            <fieldset>
              <legend className={labelClass}>{t("settings.modeLegend")}</legend>
              <div role="radiogroup" aria-label={t("settings.modeLegend")} className="grid gap-2 sm:grid-cols-3">
                {(["zero", "ollama", "custom"] as const).map((mode) => {
                  const active = settings.mode === mode;
                  return (
                    <label
                      key={mode}
                      className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 transition ${
                        active
                          ? "border-cyan-400/40 bg-cyan-400/[0.07]"
                          : "border-white/10 bg-white/[0.02] hover:border-white/20"
                      }`}
                    >
                      <input
                        type="radio"
                        name="mode"
                        value={mode}
                        checked={active}
                        onChange={() => chooseMode(mode)}
                        className="mt-1 h-3.5 w-3.5 accent-cyan-400"
                      />
                      <span>
                        <span className="block text-[12px] font-semibold text-slate-100">
                          {t(`mode.${mode}.title`)}
                        </span>
                        <span className="mt-0.5 block text-[10.5px] leading-relaxed text-slate-500">
                          {t(`mode.${mode}.detail`)}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-slate-200">
                    {t("settings.zero.title")}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                    {t("settings.zero.detail")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void refreshStatus();
                  }}
                  className="shrink-0 rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-white/10"
                >
                  {t("settings.zero.recheck")}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${browserAiBadgeTone(engineStatus)}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {t("settings.zero.builtIn", { status: browserAiBadgeText(engineStatus) })}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${
                    engineStatus?.ollamaReachable
                      ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                      : "border-white/10 bg-white/5 text-slate-400"
                  }`}
                >
                  {t("settings.zero.ollama", {
                    status: engineStatus?.ollamaReachable
                      ? t("settings.zero.ollamaDetected", {
                          count: engineStatus.ollamaModels.length,
                        })
                      : t("settings.zero.ollamaNotDetected"),
                  })}
                </span>
              </div>

              <div>
                <p className={`${labelClass} mb-2`}>{t("settings.webAi")}</p>
                <WebAiPicker
                  value={settings.webAiTarget}
                  customName={settings.customWebAiName}
                  customUrl={settings.customWebAiUrl}
                  onChangeTarget={(value) => update("webAiTarget", value)}
                  onChangeCustomName={(value) => update("customWebAiName", value)}
                  onChangeCustomUrl={(value) => update("customWebAiUrl", value)}
                  tone="dark"
                />
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
                  {t("settings.webAiHint")}
                </p>
              </div>
            </section>

            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-slate-200">
                    {t("settings.builtIn.title")}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                    {t("settings.builtIn.detail")}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${browserAiBadgeTone(engineStatus)}`}
                >
                  {browserAiBadgeText(engineStatus)}
                </span>
              </div>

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
            </section>

            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div>
                <p className="text-[12px] font-semibold text-slate-200">
                  {t("settings.ollama.title")}
                </p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  {t("settings.ollama.detail")}
                </p>
              </div>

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
            </section>

            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div>
                <p className="text-[12px] font-semibold text-slate-200">
                  {t("settings.custom.title")}
                </p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  {t("settings.custom.detail")}
                </p>
              </div>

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
            </section>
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

          <SectionCard id="tc-section-shortcuts" index={4} title={t("settings.sectionShortcuts")}>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
              <div>
                <p className="text-[11.5px] font-semibold text-slate-200">
                  {t("settings.shortcut")}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">{t("settings.shortcutValue")}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void openShortcutSettings();
                }}
                className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-medium text-slate-200 transition hover:bg-white/10"
              >
                {t("settings.openShortcuts")}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 truncate rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 font-mono text-[10.5px] text-slate-300">
                {t("settings.shortcutsUrl")}
              </code>
              <button
                type="button"
                onClick={() => {
                  void copyShortcutUrl();
                }}
                className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-medium text-slate-200 transition hover:bg-white/10"
              >
                {shortcutCopied ? t("settings.copiedUrl") : t("settings.copyUrl")}
              </button>
            </div>
            {shortcutFallback ? (
              <p className="rounded-lg border border-amber-400/20 bg-amber-400/[0.07] px-2.5 py-2 text-[10px] leading-relaxed text-amber-200/90">
                {t("error.shortcutsBlocked", { url: t("settings.shortcutsUrl") })}
              </p>
            ) : null}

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

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
            ) : null}
            {saving ? t("common.saving") : t("common.save")}
          </button>
        </form>

        {variant === "popup" ? (
          <div className="mt-4 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {t("settings.shortcut")}:{" "}
              <kbd className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                Alt+Shift+T
              </kbd>
            </span>
            <button
              type="button"
              onClick={() => {
                void browser.runtime.openOptionsPage();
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
  );
}
