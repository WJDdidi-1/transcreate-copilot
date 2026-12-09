import {
  LANGUAGES,
  customWebAiLabel,
  detectLanguage,
  getWebAiTarget,
  languageNativeName,
  type OllamaModel,
} from "@transcreate/core";
import { useEffect, useState, type FormEvent } from "react";
import { browser } from "wxt/browser";
import type { EngineStatus } from "../lib/engine-contract";
import { systemLanguageTag, useI18n } from "../lib/i18n";
import { describeError, sendBackground, type BackgroundError } from "../lib/messaging";
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  activeProfile,
  hasConfiguredKey,
  loadSettings,
  type ApiProfile,
  type EngineMode,
  type ExtensionSettings,
} from "../lib/settings";
import { LanguageSelect } from "./LanguageSelect";
import { QuickStartCard } from "./QuickStartCard";
import { WebAiPicker } from "./WebAiPicker";

interface Feedback {
  kind: "success" | "error";
  title: string;
  detail?: string;
}

const MODE_IDS: EngineMode[] = ["zero", "ollama", "custom"];

const inputClass =
  "w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-[12px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-400/15 dark:border-white/10 dark:bg-[#0a101c] dark:text-slate-100 dark:placeholder:text-slate-600";

const labelClass =
  "mb-1.5 block text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400";

function feedbackText(error: BackgroundError): string {
  const detail = error.details?.trim();
  return detail ? `${describeError(error)} — ${detail}` : describeError(error);
}

export default function PopupSettings() {
  const { t } = useI18n();

  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([]);

  async function refreshStatus() {
    const response = await sendBackground({ type: "engines:status" });
    if (response.ok) {
      setEngineStatus(response.data);
      if (response.data.ollamaReachable) {
        const names = response.data.ollamaModels;
        setOllamaModels((current) =>
          current.length > 0 ? current : names.map((name) => ({ name })),
        );
      }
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
    // The initial load runs once; `t` only labels its error.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update<K extends keyof ExtensionSettings>(key: K, value: ExtensionSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  function updateActiveProfile(patch: Partial<ApiProfile>) {
    setSettings((current) => ({
      ...current,
      apiProfiles: current.apiProfiles.map((profile) =>
        profile.id === current.activeProfileId ? { ...profile, ...patch } : profile,
      ),
    }));
    setFeedback(null);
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

  async function persist(next: ExtensionSettings): Promise<boolean> {
    const response = await sendBackground({ type: "settings:save", settings: next });
    if (!response.ok) {
      setFeedback({ kind: "error", title: t("error.couldNotSave"), detail: feedbackText(response.error) });
      return false;
    }
    setSettings(response.data);
    return true;
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    const saved = await persist(settings);
    setSaving(false);

    if (saved) {
      setFeedback({ kind: "success", title: t("success.savedTitle"), detail: t("success.savedDetail") });
      void refreshStatus();
    }
  }

  async function hideQuickStart() {
    const next = { ...settings, quickStartCollapsed: true };
    setSettings(next);
    await sendBackground({ type: "settings:save", settings: next });
  }

  async function showQuickStart() {
    const next = { ...settings, quickStartCollapsed: false };
    setSettings(next);
    await sendBackground({ type: "settings:save", settings: next });
  }

  async function handleTest() {
    const profile = activeProfile(settings);
    if (!profile) {
      return;
    }
    setTesting(true);
    setFeedback(null);

    const response = await sendBackground({
      type: "llm:test",
      config: { baseUrl: profile.baseUrl, apiKey: profile.apiKey, model: profile.model },
    });
    setTesting(false);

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

  function openUrl(url: string) {
    void browser.tabs.create({ url });
  }

  function engineReadout(): { title: string; detail: string; zeroKey: boolean } {
    if (engineStatus?.browserAi === "available") {
      return {
        title: t("engine.browserAi.title"),
        detail: t("engine.browserAi.detail"),
        zeroKey: true,
      };
    }

    if (settings.mode === "ollama" && engineStatus?.ollamaReachable) {
      return {
        title: settings.ollamaModel
          ? t("engine.ollama.title", { model: settings.ollamaModel })
          : t("engine.label.ollama"),
        detail: t("engine.ollama.detail"),
        zeroKey: true,
      };
    }

    if (settings.mode === "custom" && hasConfiguredKey(settings)) {
      const profile = activeProfile(settings);
      return {
        title: t("engine.custom.title", {
          model: profile?.model || profile?.name || t("engine.label.custom"),
        }),
        detail:
          engineStatus?.browserAi === "downloadable"
            ? t("engine.custom.detailDownloadable")
            : t("engine.custom.detail"),
        zeroKey: false,
      };
    }

    const customLabel =
      settings.customWebAiName.trim() ||
      (settings.customWebAiUrl.trim()
        ? customWebAiLabel("", settings.customWebAiUrl)
        : t("webai.customEmptyName"));
    const targetLabel =
      settings.webAiTarget === "custom"
        ? customLabel
        : getWebAiTarget(settings.webAiTarget).label;

    return {
      title: t("engine.bridge.title", { target: targetLabel }),
      detail:
        engineStatus?.browserAi === "downloadable"
          ? t("engine.bridge.detailDownloadable")
          : t("engine.bridge.detail"),
      zeroKey: true,
    };
  }

  const configured = hasConfiguredKey(settings);
  const readout = engineReadout();
  const readiness = readout.zeroKey ? t("popup.readinessZeroKey") : t("popup.readinessActive");
  const systemNative = languageNativeName(detectLanguage(systemLanguageTag()));
  const profile = activeProfile(settings) ?? DEFAULT_PROFILE;

  const nativeOptions = [
    {
      value: "auto",
      nativeName: t("language.auto"),
      hint: t("language.systemHint", { language: systemNative }),
    },
    ...LANGUAGES.map((language) => ({
      value: language.code,
      nativeName: language.nativeName,
      englishName: language.englishName,
    })),
  ];

  if (loading) {
    return (
      <div className="grid w-[380px] place-items-center bg-[#f3f4f7] px-8 py-14 dark:bg-[#060a12]">
        <span className="flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-500 dark:border-slate-700 dark:border-t-emerald-400" />
          {t("popup.loading")}
        </span>
      </div>
    );
  }

  return (
    <div className="w-[380px] bg-[#f3f4f7] text-slate-900 dark:bg-[#060a12] dark:text-slate-100">
      <div className="space-y-3 p-4">
        <header className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-400 text-[11px] font-black tracking-tight text-[#04121b] shadow-lg shadow-emerald-500/20">
              TC
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-tight tracking-tight">
                {t("app.name")}
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                {t("app.taglineCommunity")}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-50 px-2 py-1 text-[9px] font-semibold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              {t("popup.badge")}
            </span>
            <button
              type="button"
              onClick={() => {
                void browser.runtime.openOptionsPage();
              }}
              title={t("popup.openSettings")}
              aria-label={t("popup.openSettings")}
              className="grid h-6 w-6 place-items-center rounded-lg border border-black/[0.07] bg-white/70 text-[11px] text-slate-500 transition hover:bg-white hover:text-slate-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-slate-100"
            >
              ⚙
            </button>
            <button
              type="button"
              onClick={() => {
                void showQuickStart();
              }}
              title={t("popup.help")}
              aria-label={t("popup.help")}
              className="grid h-6 w-6 place-items-center rounded-lg border border-black/[0.07] bg-white/70 text-[11px] font-semibold text-slate-500 transition hover:bg-white hover:text-slate-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-slate-100"
            >
              ?
            </button>
          </div>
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

        <QuickStartCard
          collapsed={settings.quickStartCollapsed}
          onCollapse={() => {
            void hideQuickStart();
          }}
          onOpenUrl={openUrl}
        />

        <form
          onSubmit={(event) => {
            void handleSave(event);
          }}
          className="space-y-3.5 rounded-2xl border border-black/[0.06] bg-white p-3.5 shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)] dark:border-white/[0.08] dark:bg-white/[0.035] dark:shadow-none"
        >
          <fieldset>
            <legend className={labelClass}>{t("popup.webAiTitle")}</legend>
            <WebAiPicker
              value={settings.webAiTarget}
              customName={settings.customWebAiName}
              customUrl={settings.customWebAiUrl}
              onChangeTarget={(value) => update("webAiTarget", value)}
              onChangeCustomName={(value) => update("customWebAiName", value)}
              onChangeCustomUrl={(value) => update("customWebAiUrl", value)}
              compact
            />
          </fieldset>

          <div>
            <span className={labelClass}>{t("popup.nativeLangLabel")}</span>
            <LanguageSelect
              value={settings.nativeLang}
              options={nativeOptions}
              ariaLabel={t("popup.nativeLangLabel")}
              searchPlaceholder={t("language.search")}
              emptyLabel={t("language.noResults")}
              onChange={(value) => update("nativeLang", value as ExtensionSettings["nativeLang"])}
            />
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t("popup.nativeLangHint")}
            </p>
          </div>

          <div>
            <label htmlFor="personaBio" className={labelClass}>
              {t("popup.personaLabel")}
            </label>
            <textarea
              id="personaBio"
              name="personaBio"
              rows={3}
              className={`${inputClass} resize-y leading-relaxed`}
              placeholder={t("popup.personaPlaceholder")}
              value={settings.personaBio}
              onChange={(event) => update("personaBio", event.target.value)}
            />
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t("popup.personaHint")}
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-black/[0.07] dark:border-white/10">
            <button
              type="button"
              aria-expanded={advancedOpen}
              aria-controls="tc-advanced-settings"
              onClick={() => setAdvancedOpen((open) => !open)}
              className="flex w-full items-center justify-between gap-2 bg-[#fafafa] px-3 py-2.5 text-left transition hover:bg-black/[0.02] dark:bg-white/[0.02] dark:hover:bg-white/[0.05]"
            >
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {t("popup.advanced")}{" "}
                <span className="text-slate-400 dark:text-slate-500">{t("popup.advancedHint")}</span>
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
              <div
                id="tc-advanced-settings"
                className="space-y-3 border-t border-black/[0.06] p-3 dark:border-white/10"
              >
                <fieldset>
                  <legend className={labelClass}>{t("popup.engineMode")}</legend>
                  <div role="radiogroup" aria-label={t("popup.engineMode")} className="grid gap-1.5">
                    {MODE_IDS.map((mode) => {
                      const active = settings.mode === mode;
                      return (
                        <label
                          key={mode}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 transition ${
                            active
                              ? "border-emerald-500/40 bg-emerald-50 dark:border-emerald-400/35 dark:bg-emerald-400/[0.07]"
                              : "border-black/[0.07] bg-white hover:border-black/15 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/20"
                          }`}
                        >
                          <input
                            type="radio"
                            name="mode"
                            value={mode}
                            checked={active}
                            onChange={() => chooseMode(mode)}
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
                              {t(`mode.${mode}.title`)}
                            </span>
                            <span className="block text-[9.5px] text-slate-500 dark:text-slate-400">
                              {t(`mode.${mode}.detail`)}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {settings.mode === "zero" ? (
                  <p className="rounded-lg border border-emerald-500/20 bg-emerald-50 px-2.5 py-2 text-[10px] leading-relaxed text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/[0.06] dark:text-emerald-300">
                    {t("mode.zero.note")}
                  </p>
                ) : null}

                {settings.mode === "ollama" ? (
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="ollamaBaseUrl" className={labelClass}>
                        {t("popup.ollamaBaseUrl")}
                      </label>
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
                          {detecting ? t("common.detecting") : t("common.detect")}
                        </button>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                        {t("popup.ollamaBaseUrlHint")}
                      </p>
                    </div>

                    <div>
                      <label htmlFor="ollamaModel" className={labelClass}>
                        {t("popup.ollamaModel")}
                      </label>
                      {ollamaModels.length > 0 ? (
                        <select
                          id="ollamaModel"
                          name="ollamaModel"
                          className={inputClass}
                          value={settings.ollamaModel}
                          onChange={(event) => update("ollamaModel", event.target.value)}
                        >
                          <option value="">{t("popup.ollamaModelChoose")}</option>
                          {settings.ollamaModel &&
                          !ollamaModels.some((model) => model.name === settings.ollamaModel) ? (
                            <option value={settings.ollamaModel}>
                              {t("popup.ollamaModelSaved", { model: settings.ollamaModel })}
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
                      <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                        {ollamaModels.length > 0
                          ? t("popup.ollamaModelHintDetected")
                          : t("popup.ollamaModelHintEmpty")}
                      </p>
                    </div>
                  </div>
                ) : null}

                {settings.mode === "custom" ? (
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="baseUrl" className={labelClass}>
                        {t("popup.apiBaseUrl")}
                      </label>
                      <input
                        id="baseUrl"
                        name="baseUrl"
                        type="url"
                        spellCheck={false}
                        autoComplete="off"
                        className={inputClass}
                        placeholder={DEFAULT_PROFILE.baseUrl}
                        value={profile.baseUrl}
                        onChange={(event) => updateActiveProfile({ baseUrl: event.target.value })}
                      />
                      <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                        {t("popup.apiBaseUrlHint")}
                      </p>
                    </div>

                    <div>
                      <label htmlFor="apiKey" className={labelClass}>
                        {t("popup.apiKey")}
                      </label>
                      <div className="relative">
                        <input
                          id="apiKey"
                          name="apiKey"
                          type={showKey ? "text" : "password"}
                          spellCheck={false}
                          autoComplete="off"
                          className={`${inputClass} pr-14 font-mono`}
                          placeholder="sk-…"
                          value={profile.apiKey}
                          onChange={(event) => updateActiveProfile({ apiKey: event.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey((visible) => !visible)}
                          className="absolute inset-y-0 right-0 rounded-r-xl px-2.5 text-[10px] font-medium text-slate-400 transition hover:text-emerald-600 dark:hover:text-emerald-300"
                          aria-label={showKey ? t("popup.hideKey") : t("popup.showKey")}
                        >
                          {showKey ? t("common.hide") : t("common.show")}
                        </button>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                        {t("popup.apiKeyHint")}
                      </p>
                    </div>

                    <div>
                      <label htmlFor="model" className={labelClass}>
                        {t("popup.apiModel")}
                      </label>
                      <input
                        id="model"
                        name="model"
                        type="text"
                        spellCheck={false}
                        autoComplete="off"
                        className={inputClass}
                        placeholder={DEFAULT_PROFILE.model}
                        value={profile.model}
                        onChange={(event) => updateActiveProfile({ model: event.target.value })}
                      />
                    </div>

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
                      {testing ? t("common.testing") : t("common.test")}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void browser.runtime.openOptionsPage();
                      }}
                      className="w-full rounded-xl border border-black/10 bg-transparent px-3 py-1.5 text-[10px] font-medium text-slate-500 transition hover:bg-black/[0.03] dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/[0.05]"
                    >
                      {t("popup.fullSettings")}
                    </button>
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
            {saving ? t("common.saving") : t("common.save")}
          </button>
        </form>

        <footer className="flex items-center justify-between px-0.5 text-[9.5px] text-slate-500 dark:text-slate-500">
          <span>
            {t("popup.footerDrawer")}{" "}
            <kbd className="rounded border border-black/10 bg-white px-1 py-0.5 font-sans text-[9px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              ⌥⇧T
            </kbd>
          </span>
          <button
            type="button"
            onClick={() => {
              void browser.runtime.openOptionsPage();
            }}
            className="font-medium text-emerald-700 transition hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            {t("popup.fullSettings")}
          </button>
        </footer>
      </div>
    </div>
  );
}
