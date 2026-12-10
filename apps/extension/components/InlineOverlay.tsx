import type { TranscreateTone } from "@transcreate/core";
import { useSyncExternalStore } from "react";
import type { DirectEngineId } from "../lib/engine-contract";
import { useI18n, type TFunction } from "../lib/i18n";
import type { InlineAnchor, InlineRewriteController, InlineState } from "../lib/inline-controller";

interface InlineOverlayProps {
  controller: InlineRewriteController;
  onOpenSettings: () => void;
}

const TONES: TranscreateTone[] = ["casual", "technical", "storytelling"];

const ENGINE_KEY: Record<DirectEngineId, "custom" | "ollama" | "browserAi" | "localModel"> = {
  custom: "custom",
  ollama: "ollama",
  "browser-ai": "browserAi",
  "local-model": "localModel",
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function formatBytes(value: number): string {
  if (value < 1_024) {
    return `${value} B`;
  }
  if (value < 1_024 * 1_024) {
    return `${(value / 1_024).toFixed(1)} KB`;
  }
  if (value < 1_024 * 1_024 * 1_024) {
    return `${(value / (1_024 * 1_024)).toFixed(1)} MB`;
  }
  return `${(value / (1_024 * 1_024 * 1_024)).toFixed(2)} GB`;
}

function engineLabel(t: TFunction, engine: DirectEngineId | undefined): string {
  return engine ? t(`engine.label.${ENGINE_KEY[engine]}`) : "";
}

function barPosition(anchor: InlineAnchor | null): { left: number; top: number; width: number } {
  const width = Math.min(320, Math.max(260, window.innerWidth - 24));
  if (!anchor) {
    return { left: Math.max(12, window.innerWidth - width - 20), top: 72, width };
  }
  const left = clamp(anchor.left, 8, Math.max(8, window.innerWidth - width - 8));
  const estimatedHeight = 96;
  const below = anchor.bottom + 8;
  const top =
    below + estimatedHeight <= window.innerHeight - 8
      ? below
      : Math.max(8, anchor.top - estimatedHeight - 8);
  return { left, top, width };
}

function microPosition(anchor: InlineAnchor): { left: number; top: number } | null {
  if (anchor.bottom < 0 || anchor.top > window.innerHeight) {
    return null;
  }
  const size = 24;
  return {
    left: clamp(anchor.right - size + 6, 8, Math.max(8, window.innerWidth - size - 8)),
    top: clamp(anchor.bottom - size / 2, 8, Math.max(8, window.innerHeight - size - 8)),
  };
}

function errorText(t: TFunction, state: InlineState): string {
  if (state.error === "inline.empty") {
    return t("inline.empty", { shortcut: state.shortcutLabel });
  }
  if (state.error === "inline.failed") {
    return t("inline.failed");
  }
  if (state.error === "inline.garbled") {
    return t("error.garbledOutput");
  }
  return state.error || t("inline.failed");
}

function ProgressLine({ state, t }: { state: InlineState; t: TFunction }) {
  const progress = state.progress;
  if (progress && (progress.status === "downloading" || progress.stage === "download")) {
    const percent =
      typeof progress.percent === "number" ? Math.round(progress.percent) : undefined;
    return (
      <div className="mt-1.5 space-y-1">
        <div className="h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-400 transition-all duration-500"
            style={{ width: `${percent ?? 15}%` }}
          />
        </div>
        <p className="text-[9px] text-cyan-100/70">
          {percent !== undefined
            ? t("inline.downloading", { percent })
            : progress.loaded !== undefined && progress.total !== undefined
              ? t("inline.downloadingBytes", {
                  loaded: formatBytes(progress.loaded),
                  total: formatBytes(progress.total),
                })
              : t("inline.modelNotDownloaded")}
        </p>
      </div>
    );
  }
  return null;
}

/**
 * The micro trigger and the result bar. It is mounted inside the extension's
 * Shadow DOM so the page's CSS cannot move or restyle it.
 */
export function InlineOverlay({ controller, onOpenSettings }: InlineOverlayProps) {
  const { t } = useI18n();
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  const micro =
    state.anchor && state.fieldFocused && state.phase === "idle"
      ? microPosition(state.anchor)
      : null;
  const position = barPosition(state.barAnchor);
  const toneLabel = t(`tone.${state.tone}`);
  const nextTone = TONES[(TONES.indexOf(state.tone) + 1) % TONES.length] ?? "casual";

  return (
    <>
      {micro ? (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            void controller.triggerFocused();
          }}
          title={t("inline.micro")}
          aria-label={t("inline.micro")}
          style={{ left: micro.left, top: micro.top }}
          className="tc-inline-micro fixed z-[2147483647] grid h-6 w-6 place-items-center rounded-full border border-cyan-200/40 bg-[#070d18]/95 text-[11px] text-cyan-200 shadow-[0_8px_22px_-8px_rgba(34,211,238,0.7)] backdrop-blur-md transition hover:border-cyan-100/80 hover:text-white"
        >
          <span aria-hidden="true">✦</span>
        </button>
      ) : null}

      {state.phase !== "idle" && state.barAnchor ? (
        <div
          role="status"
          aria-label={t("inline.barAria")}
          style={{ left: position.left, top: position.top, width: position.width }}
          className="tc-inline-bar fixed z-[2147483647] overflow-hidden rounded-xl border border-white/10 bg-[#080d17]/97 p-2.5 text-slate-100 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl"
        >
          {state.phase === "loading" ? (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-semibold">
                  <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
                  <span className="truncate">{t("inline.loading")}</span>
                </span>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[8.5px] text-slate-400">
                  {state.targetLangName}
                </span>
              </div>
              <ProgressLine state={state} t={t} />
            </div>
          ) : state.phase === "error" ? (
            <div>
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10.5px] font-semibold text-rose-200">
                  {t("inline.failed")}
                </p>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => controller.dismiss()}
                  aria-label={t("inline.dismiss")}
                  className="grid h-5 w-5 shrink-0 place-items-center rounded text-[12px] text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
                >
                  ×
                </button>
              </div>
              <p className="mt-1 max-h-16 overflow-y-auto break-words text-[10px] leading-relaxed text-rose-100/80">
                {errorText(t, state)}
              </p>
              {state.notes[0] ? (
                <p
                  title={state.notes.join("\n")}
                  className="mt-1 truncate text-[8.5px] text-slate-500"
                >
                  {state.notes[0]}
                </p>
              ) : null}
              <div className="mt-1.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    void controller.retry();
                  }}
                  className="rounded-md bg-white/10 px-2 py-1 text-[9.5px] font-semibold text-white transition hover:bg-white/15"
                >
                  {t("common.retry")}
                </button>
                {state.canUndo ? (
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => controller.undo()}
                    className="rounded-md border border-white/10 px-2 py-1 text-[9.5px] font-medium text-slate-300 transition hover:bg-white/10"
                  >
                    {t("inline.undo")}
                  </button>
                ) : null}
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={onOpenSettings}
                  className="rounded-md px-1.5 py-1 text-[9.5px] font-medium text-slate-500 transition hover:text-slate-200"
                >
                  {t("common.settings")}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-400/20 text-[9px] font-bold text-emerald-300">
                    ✓
                  </span>
                  <span className="truncate text-[10.5px] font-semibold text-emerald-200">
                    {t("inline.localized")}
                  </span>
                </span>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => controller.dismiss()}
                  aria-label={t("inline.dismiss")}
                  className="grid h-5 w-5 shrink-0 place-items-center rounded text-[12px] text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
                >
                  ×
                </button>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span
                  className="truncate text-[9px] text-slate-500"
                  title={state.notes.join("\n")}
                >
                  {engineLabel(t, state.engine)}
                  {state.engine ? ` · ${state.targetLangName}` : state.targetLangName}
                </span>

                <div className="flex shrink-0 items-center gap-1">
                  {state.variants.length > 1 ? (
                    <div
                      role="group"
                      aria-label={t("inline.switchVariant")}
                      className="flex items-center gap-0.5 rounded-md border border-white/10 bg-black/25 p-0.5"
                    >
                      {state.variants.map((_, index) => (
                        <button
                          key={index}
                          type="button"
                          aria-pressed={state.activeIndex === index}
                          aria-label={t("inline.variant", { index: index + 1 })}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            void controller.selectVariant(index);
                          }}
                          className={`h-4 w-4 rounded text-[8.5px] font-semibold transition ${
                            state.activeIndex === index
                              ? "bg-cyan-300/20 text-cyan-100"
                              : "text-slate-500 hover:bg-white/10 hover:text-slate-200"
                          }`}
                        >
                          {index + 1}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <button
                    type="button"
                    title={t("inline.switchTone", { tone: t(`tone.${nextTone}`) })}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      void controller.changeTone(nextTone);
                    }}
                    className="rounded-md border border-white/10 px-1.5 py-0.5 text-[9px] font-medium text-slate-300 transition hover:bg-white/10 hover:text-cyan-200"
                  >
                    {t("inline.tone")}: {toneLabel}
                  </button>

                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => controller.undo()}
                    className="rounded-md border border-white/10 px-1.5 py-0.5 text-[9px] font-medium text-slate-300 transition hover:bg-white/10 hover:text-amber-200"
                  >
                    {t("inline.undo")}
                  </button>
                </div>
              </div>

              {state.variants.length === 1 && state.engine === "local-model" ? (
                <p className="mt-1 text-[8.5px] leading-relaxed text-slate-500">
                  {t("inline.singleVariant")}
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}
