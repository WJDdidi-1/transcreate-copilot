import { useI18n } from "../lib/i18n";
import type { WebAiSelectionId } from "../lib/settings";
import { WebAiIcon } from "./WebAiIcon";

interface SuperPromptCardProps {
  prompt: string;
  targetId: WebAiSelectionId;
  targetLabel: string;
  includedInQuery?: boolean;
  reason?: string | null;
  copied: boolean;
  /** `panel` is the compact Vibe Check version; `drawer` is the full one. */
  size?: "panel" | "drawer";
  onCopy: () => void;
  onCopyAndOpen: () => void;
  onOpenSettings?: () => void;
}

/**
 * The zero-key state: a locally assembled super prompt, typeset as a readable
 * artifact rather than a wall of text. The primary path copies and opens the
 * chosen web AI in one click; the secondary copies only.
 */
export function SuperPromptCard({
  prompt,
  targetId,
  targetLabel,
  includedInQuery,
  reason,
  copied,
  size = "drawer",
  onCopy,
  onCopyAndOpen,
  onOpenSettings,
}: SuperPromptCardProps) {
  const { t } = useI18n();
  const compact = size === "panel";
  const preview = compact ? prompt.slice(0, 700) : prompt;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-cyan-300/20 bg-[linear-gradient(155deg,rgba(34,211,238,0.10),rgba(16,185,129,0.04)_45%,rgba(8,13,23,0.02))]">
      <div className="tc-dots pointer-events-none absolute inset-0 opacity-30" />
      <div className="relative p-3.5">
        <header className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[8.5px] font-semibold uppercase tracking-[0.2em] text-cyan-300/80">
              {t("bridge.label")}
            </p>
            <h3 className="mt-1 text-[12.5px] font-semibold tracking-tight text-white">
              {t("bridge.title")}
            </h3>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2 py-1 text-[9px] font-medium text-slate-300">
            <WebAiIcon id={targetId} size="sm" />
            {targetLabel}
          </span>
        </header>

        <div className="relative mt-2.5">
          <div
            className={`tc-scroll overflow-hidden rounded-xl border border-white/[0.08] bg-[#050a13]/70 px-3 py-2.5 ${
              compact ? "max-h-24" : "max-h-40"
            }`}
          >
            <p className="tc-prompt-preview text-slate-300/90">{preview}</p>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 rounded-b-xl bg-gradient-to-t from-[#050a13] to-transparent" />
        </div>

        <div className="mt-2 flex items-center justify-between text-[9px] text-slate-500">
          <span>{t("bridge.assembled", { chars: prompt.length.toLocaleString() })}</span>
          {copied ? (
            <span className="tc-copy-pop inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-semibold text-emerald-200">
              {t("bridge.copied")}
            </span>
          ) : null}
        </div>

        {reason ? (
          <p className="mt-1.5 text-[9.5px] leading-relaxed text-cyan-100/45">{reason}</p>
        ) : null}
        {includedInQuery === false ? (
          <p className="mt-1 text-[9.5px] leading-relaxed text-cyan-100/45">
            {t("bridge.providerNoPrefill")}
          </p>
        ) : null}

        <div className="mt-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onCopyAndOpen}
            className="group relative flex w-full items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-r from-cyan-300 via-emerald-300 to-emerald-400 px-3 py-2 text-[11px] font-semibold text-ink-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 active:scale-[0.99]"
          >
            <span className="tc-sheen pointer-events-none absolute inset-0" />
            <span className="relative flex items-center gap-1.5">
              {copied
                ? t("bridge.open", { target: targetLabel })
                : t("bridge.copyOpen", { target: targetLabel })}
              <span aria-hidden="true">↗</span>
            </span>
          </button>
          <div className="grid grid-cols-[1fr_auto] gap-1.5">
            <button
              type="button"
              onClick={onCopy}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] font-medium text-slate-300 transition hover:bg-white/[0.08] hover:text-cyan-200 active:scale-[0.99]"
            >
              {copied ? t("bridge.copiedClipboard") : t("bridge.copyOnly")}
            </button>
            {onOpenSettings ? (
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-xl border border-white/10 px-2.5 py-1.5 text-[10px] font-medium text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-200"
              >
                {t("bridge.settings")}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
