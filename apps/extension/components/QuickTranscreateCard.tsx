import {
  isGarbledOutput,
  languageEnglishName,
  resolveNativeLanguage,
  type PlatformId,
  type RewriteResponse,
} from "@transcreate/core";
import { useEffect, useRef, useState } from "react";
import { copyText } from "../lib/clipboard";
import type { DirectEngineId } from "../lib/engine-contract";
import { systemLanguageTag, useI18n } from "../lib/i18n";
import { describeError, sendBackground } from "../lib/messaging";
import type { ExtensionSettings } from "../lib/settings";
import { resolveTargetLanguage } from "../lib/target-language";

interface QuickTranscreateCardProps {
  settings: ExtensionSettings;
  platform: PlatformId;
  onPlatformChange: (platform: PlatformId) => void;
  onOpenSettings: () => void;
}

const PLATFORMS: { id: PlatformId; label: string }[] = [
  { id: "reddit", label: "Reddit" },
  { id: "x", label: "X" },
  { id: "producthunt", label: "Product Hunt" },
];

const ENGINE_I18N: Record<DirectEngineId, "custom" | "ollama" | "browserAi" | "localModel"> = {
  custom: "custom",
  ollama: "ollama",
  "browser-ai": "browserAi",
  "local-model": "localModel",
};

type Notice = { kind: "success" | "error"; message: string } | null;

/**
 * The popup's quick test box. Results stay inline: the same background engine
 * router runs, but no tab is ever opened and no prompt is copied anywhere.
 */
export function QuickTranscreateCard({
  settings,
  platform,
  onPlatformChange,
  onOpenSettings,
}: QuickTranscreateCardProps) {
  const { t } = useI18n();

  const [draft, setDraft] = useState("");
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<RewriteResponse | null>(null);
  const [engine, setEngine] = useState<DirectEngineId | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
    };
  }, []);

  async function handleCopy(text: string, key: string) {
    const copied = await copyText(text);
    if (!copied) {
      setNotice({ kind: "error", message: t("drawer.notice.clipboardBlocked") });
      return;
    }
    setCopiedKey(key);
    if (copyTimer.current !== null) {
      window.clearTimeout(copyTimer.current);
    }
    copyTimer.current = window.setTimeout(() => setCopiedKey(null), 1_600);
  }

  async function generate() {
    const sourceText = draft.trim();
    if (!sourceText || generating) {
      return;
    }

    setGenerating(true);
    setResult(null);
    setEngine(null);
    setNotice(null);
    setCopiedKey(null);

    const nativeLang = resolveNativeLanguage(settings.nativeLang, systemLanguageTag());
    const target = resolveTargetLanguage({ override: settings.targetLang, platformId: platform });
    const response = await sendBackground({
      type: "llm:rewrite",
      input: {
        sourceText,
        sourceLang: languageEnglishName(nativeLang),
        targetPlatform: platform,
        tone: settings.defaultTone,
        targetLang: target.name,
        personaBio: settings.personaBio || undefined,
      },
    });

    setGenerating(false);

    if (!response.ok) {
      setNotice({
        kind: "error",
        message:
          response.error.kind === "garbled"
            ? t("error.garbledOutput")
            : describeError(response.error),
      });
      return;
    }
    if (response.data.kind === "error") {
      setNotice({
        kind: "error",
        message:
          response.data.code === "garbled" ? t("error.garbledOutput") : response.data.reason,
      });
      return;
    }

    // Show only variants that pass the garbled-output guard; if none survive,
    // keep the draft visible and present the recovery hint instead.
    const safeVariants = response.data.data.variants.filter(
      (variant) => !isGarbledOutput(variant.text),
    );
    if (safeVariants.length === 0) {
      setNotice({ kind: "error", message: t("error.garbledOutput") });
      return;
    }

    setResult({ ...response.data.data, variants: safeVariants });
    setEngine(response.data.engine);
  }

  return (
    <section className="rounded-xl border border-black/[0.06] bg-white p-3 shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)] dark:border-white/[0.08] dark:bg-white/[0.035] dark:shadow-none">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
          {t("popup.quick.title")}
        </p>
        <div
          role="group"
          aria-label={t("popup.quick.platformAria")}
          className="flex items-center gap-0.5 rounded-full border border-black/[0.06] bg-[#f6f7f9] p-0.5 dark:border-white/10 dark:bg-white/[0.04]"
        >
          {PLATFORMS.map((option) => {
            const active = platform === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => onPlatformChange(option.id)}
                className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-medium transition ${
                  active
                    ? "bg-white text-slate-900 shadow-sm dark:bg-white/[0.12] dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <textarea
        rows={3}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            void generate();
          }
        }}
        placeholder={t("popup.quick.placeholder")}
        className="tc-scroll mt-2 w-full resize-none rounded-lg border border-black/[0.08] bg-[#fafafa] px-2.5 py-2 text-[11.5px] leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-400/15 dark:border-white/10 dark:bg-[#0a101c] dark:text-slate-100 dark:placeholder:text-slate-600"
      />

      <button
        type="button"
        onClick={() => {
          void generate();
        }}
        disabled={generating || !draft.trim()}
        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-3 py-2 text-[11.5px] font-semibold text-[#04121b] shadow-lg shadow-emerald-500/20 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        {generating ? (
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-[#04121b]/30 border-t-[#04121b]" />
        ) : null}
        {generating
          ? t("popup.quick.generating")
          : t("popup.quick.generate", {
              platform: PLATFORMS.find((item) => item.id === platform)?.label ?? platform,
            })}
      </button>

      {notice ? (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[10px] leading-relaxed ${
            notice.kind === "success"
              ? "border-emerald-500/25 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200"
              : "border-rose-500/25 bg-rose-50 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
          }`}
        >
          {notice.message}
          {notice.kind === "error" ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="ml-1 font-semibold underline underline-offset-2"
            >
              {t("popup.quick.settings")}
            </button>
          ) : null}
        </div>
      ) : null}

      {result ? (
        <div className="tc-scroll mt-2 max-h-[132px] space-y-1.5 overflow-y-auto">
          <div className="flex items-center justify-between">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              {t("popup.quick.result")}
            </p>
            {engine ? (
              <span className="rounded-full border border-black/[0.06] px-1.5 py-0.5 text-[8.5px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                {t(`engine.label.${ENGINE_I18N[engine]}`)}
              </span>
            ) : null}
          </div>
          {result.variants.map((variant, index) => {
            const key = `quick-${index}`;
            return (
              <article
                key={`${variant.label}-${index}`}
                className="rounded-lg border border-black/[0.06] bg-[#fafafa] px-2.5 py-2 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-emerald-700 dark:text-emerald-300">
                    {variant.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopy(variant.text, key);
                    }}
                    className="rounded-md px-1 py-0.5 text-[9px] font-medium text-slate-500 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-300"
                  >
                    {copiedKey === key ? `✓ ${t("common.copied")}` : t("common.copy")}
                  </button>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-800 dark:text-slate-100">
                  {variant.text}
                </p>
              </article>
            );
          })}
        </div>
      ) : null}

      <p className="mt-2 text-[9px] leading-relaxed text-slate-500 dark:text-slate-500">
        {t("popup.quick.hint")}
      </p>
    </section>
  );
}
