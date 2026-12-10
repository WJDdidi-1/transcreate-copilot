import {
  LANGUAGES,
  customWebAiLabel,
  detectLanguage,
  getWebAiTarget,
  languageNativeName,
  resolveQuickPlatformId,
  type PlatformId,
} from "@transcreate/core";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { browser } from "wxt/browser";
import type { EngineStatus } from "../lib/engine-contract";
import { systemLanguageTag, useI18n } from "../lib/i18n";
import { sendBackground } from "../lib/messaging";
import { openSettingsSection } from "../lib/navigation";
import {
  DEFAULT_SETTINGS,
  activeProfile,
  hasConfiguredKey,
  loadSettings,
  saveSettings,
  type ExtensionSettings,
} from "../lib/settings";
import { LanguageSelect } from "./LanguageSelect";
import { QuickStartCard } from "./QuickStartCard";
import { QuickTranscreateCard } from "./QuickTranscreateCard";

interface Feedback {
  kind: "success" | "error";
  title: string;
  detail?: string;
}

const QUICK_PLATFORM_KEY = "transcreate:quick-platform";

const personaInputClass =
  "min-w-0 flex-1 rounded-lg border border-black/[0.08] bg-[#fafafa] px-2 py-1 text-[11px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-400/15 dark:border-white/10 dark:bg-[#0a101c] dark:text-slate-100 dark:placeholder:text-slate-600";

export default function PopupSettings() {
  const { t, locale, previewLocale } = useI18n();

  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [personaEditing, setPersonaEditing] = useState(false);
  const [personaDraft, setPersonaDraft] = useState("");
  const [quickPlatform, setQuickPlatform] = useState<PlatformId>("reddit");

  const mainRef = useRef<HTMLDivElement | null>(null);

  // Chrome can restore the popup document's previous scroll offset. The root is
  // now a fixed 380px column with its own header, so force both scroll roots to
  // the top on mount: the title and the language/gear/help buttons stay visible.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [loading]);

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

    void (async () => {
      const response = await sendBackground({ type: "engines:status" });
      if (active && response.ok) {
        setEngineStatus(response.data);
      }
    })();

    void (async () => {
      let tabUrl: string | undefined;
      try {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        tabUrl = tab?.url;
      } catch {
        // Some browsers hide the active URL without the tabs permission.
      }

      let lastChoice: unknown;
      try {
        const stored = await browser.storage.local.get(QUICK_PLATFORM_KEY);
        lastChoice = stored[QUICK_PLATFORM_KEY];
      } catch {
        // No previous choice; Reddit is the fallback.
      }

      if (active) {
        setQuickPlatform(resolveQuickPlatformId(tabUrl, lastChoice));
      }
    })();

    return () => {
      active = false;
    };
    // The initial load runs once; `t` only labels its error.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function persist(next: ExtensionSettings): Promise<boolean> {
    setSettings(next);
    try {
      const saved = await saveSettings(next);
      setSettings(saved);
      setFeedback(null);
      return true;
    } catch (error) {
      setFeedback({
        kind: "error",
        title: t("error.couldNotSave"),
        detail: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }

  function switchUi(next: "zh-CN" | "en") {
    previewLocale(next);
    void persist({ ...settings, uiLanguage: next });
  }

  function choosePlatform(platform: PlatformId) {
    setQuickPlatform(platform);
    void browser.storage.local.set({ [QUICK_PLATFORM_KEY]: platform });
  }

  function savePersona(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    void persist({ ...settings, personaBio: personaDraft.trim() }).then((saved) => {
      if (saved) {
        setPersonaEditing(false);
      }
    });
  }

  const configured = hasConfiguredKey(settings);
  const targetLabel =
    settings.webAiTarget === "custom"
      ? settings.customWebAiName.trim() ||
        (settings.customWebAiUrl.trim()
          ? customWebAiLabel("", settings.customWebAiUrl)
          : t("webai.customEmptyName"))
      : getWebAiTarget(settings.webAiTarget).label;

  const readyLabel =
    settings.mode === "custom" && configured
      ? t("popup.statusReadyActive")
      : t("popup.statusReady");

  const enginePill =
    engineStatus?.browserAi === "available"
      ? t("popup.statusEngine", { engine: t("popup.engineChromeAi") })
      : configured
        ? t("popup.statusEngine", {
            engine: activeProfile(settings)?.model || t("engine.label.custom"),
          })
        : settings.mode === "ollama" && engineStatus?.ollamaReachable
          ? t("popup.statusEngine", {
              engine: settings.ollamaModel || t("engine.label.ollama"),
            })
          : t("popup.statusBridge", { target: targetLabel });

  const personaText = settings.personaBio.trim()
    ? t("popup.personaPill", { bio: settings.personaBio.trim() })
    : t("popup.personaEmpty");

  const nativeResolved =
    settings.nativeLang === "auto" ? detectLanguage(systemLanguageTag()) : settings.nativeLang;

  const nativeOptions = [
    {
      value: "auto",
      nativeName: t("language.auto"),
      hint: t("language.systemHint", {
        language: languageNativeName(detectLanguage(systemLanguageTag())),
      }),
    },
    ...LANGUAGES.map((language) => ({
      value: language.code,
      nativeName: language.nativeName,
      englishName: language.englishName,
    })),
  ];

  const uiIsChinese = locale === "zh-CN" || locale === "zh-TW";

  if (loading) {
    return (
      <div className="grid w-[380px] place-items-center bg-[#f3f4f7] px-8 pb-14 pt-16 dark:bg-[#060a12]">
        <span className="flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-500 dark:border-slate-700 dark:border-t-emerald-400" />
          {t("popup.loading")}
        </span>
      </div>
    );
  }

  return (
    <div className="flex max-h-[600px] w-[380px] flex-col overflow-hidden bg-[#f3f4f7] text-slate-900 dark:bg-[#060a12] dark:text-slate-100">
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-400 text-[9px] font-black tracking-tight text-[#04121b] shadow-lg shadow-emerald-500/20">
            TC
          </span>
          <span className="truncate text-[13px] font-semibold leading-none tracking-tight">
            {t("drawer.title")}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div
            role="group"
            aria-label={t("popup.uiToggle")}
            className="inline-flex items-center rounded-full border border-black/[0.07] bg-white/70 p-0.5 dark:border-white/10 dark:bg-white/[0.04]"
          >
            <button
              type="button"
              aria-pressed={uiIsChinese}
              title={t("popup.uiToggle")}
              onClick={() => switchUi("zh-CN")}
              className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold transition ${
                uiIsChinese
                  ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              {t("popup.uiChinese")}
            </button>
            <button
              type="button"
              aria-pressed={locale === "en"}
              title={t("popup.uiToggle")}
              onClick={() => switchUi("en")}
              className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold transition ${
                locale === "en"
                  ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              {t("popup.uiEnglish")}
            </button>
          </div>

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
            aria-expanded={helpOpen}
            aria-controls="tc-popup-help"
            onClick={() => setHelpOpen((open) => !open)}
            title={t("popup.help")}
            aria-label={t("popup.help")}
            className={`grid h-6 w-6 place-items-center rounded-lg border text-[11px] font-semibold transition ${
              helpOpen
                ? "border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
                : "border-black/[0.07] bg-white/70 text-slate-500 hover:bg-white hover:text-slate-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-slate-100"
            }`}
          >
            ?
          </button>
        </div>
      </header>

      <main
        ref={mainRef}
        className="tc-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 pb-4"
      >
        {helpOpen ? (
          <div id="tc-popup-help">
            <QuickStartCard
              collapsed={false}
              onCollapse={() => setHelpOpen(false)}
              onOpenUrl={(url) => {
                void browser.tabs.create({ url });
              }}
            />
          </div>
        ) : null}

        <section className="divide-y divide-black/[0.06] rounded-xl border border-black/[0.06] bg-white shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)] dark:divide-white/[0.07] dark:border-white/[0.08] dark:bg-white/[0.035] dark:shadow-none">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              <span className="truncate">{readyLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                void openSettingsSection("engines");
              }}
              title={t("popup.openEngineSettings")}
              className="max-w-[145px] shrink-0 truncate rounded-full border border-emerald-500/20 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-medium text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300 dark:hover:bg-emerald-400/15"
            >
              {enginePill}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-3 py-1.5">
            <span className="shrink-0 text-[11px] text-slate-600 dark:text-slate-300">
              {t("popup.nativeLabel")}
            </span>
            <LanguageSelect
              value={settings.nativeLang}
              options={nativeOptions}
              ariaLabel={t("popup.nativeLabel")}
              searchPlaceholder={t("language.search")}
              emptyLabel={t("language.noResults")}
              compact
              compactLabel={languageNativeName(nativeResolved)}
              className="w-[150px]"
              onChange={(value) => {
                void persist({
                  ...settings,
                  nativeLang: value as ExtensionSettings["nativeLang"],
                });
              }}
            />
          </div>

          <div className="px-3 py-1.5">
            {personaEditing ? (
              <form onSubmit={savePersona} className="flex items-center gap-1.5">
                <input
                  autoFocus
                  type="text"
                  value={personaDraft}
                  onChange={(event) => setPersonaDraft(event.target.value)}
                  placeholder={t("popup.personaPlaceholder")}
                  aria-label={t("popup.personaLabel")}
                  className={personaInputClass}
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-1 text-[9.5px] font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
                >
                  {t("popup.personaSave")}
                </button>
                <button
                  type="button"
                  onClick={() => setPersonaEditing(false)}
                  className="shrink-0 rounded-md px-1.5 py-1 text-[9.5px] font-medium text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {t("popup.personaCancel")}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPersonaDraft(settings.personaBio);
                  setPersonaEditing(true);
                }}
                title={personaText}
                className="flex w-full items-center justify-between gap-2 rounded-md text-left transition hover:text-slate-900 dark:hover:text-white"
              >
                <span className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                  {personaText}
                </span>
                <span aria-hidden="true" className="shrink-0 text-[9px] text-slate-400">
                  ▸
                </span>
              </button>
            )}
          </div>
        </section>

        <QuickTranscreateCard
          settings={settings}
          platform={quickPlatform}
          targetLabel={targetLabel}
          onPlatformChange={choosePlatform}
          onOpenSettings={() => {
            void openSettingsSection("engines");
          }}
        />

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

        <footer className="flex items-center justify-between px-0.5 text-[9px] text-slate-500 dark:text-slate-500">
          <span>
            {t("popup.footerDrawer")}{" "}
            <kbd className="rounded border border-black/10 bg-white px-1 py-0.5 font-sans text-[8.5px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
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
      </main>
    </div>
  );
}
