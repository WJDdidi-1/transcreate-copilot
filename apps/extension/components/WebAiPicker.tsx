import { WEB_AI_TARGETS } from "@transcreate/core";
import { useI18n } from "../lib/i18n";
import type { WebAiSelectionId } from "../lib/settings";
import { WebAiIcon } from "./WebAiIcon";

interface WebAiPickerProps {
  value: WebAiSelectionId;
  customName: string;
  customUrl: string;
  onChangeTarget: (value: WebAiSelectionId) => void;
  onChangeCustomName: (value: string) => void;
  onChangeCustomUrl: (value: string) => void;
  tone?: "auto" | "dark";
  compact?: boolean;
}

const CARD_BASE =
  "relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-1 py-2 transition";

function cardClass(active: boolean, tone: "auto" | "dark"): string {
  if (active) {
    return `${CARD_BASE} border-emerald-500/50 bg-emerald-50 ring-1 ring-emerald-500/20 dark:border-emerald-400/40 dark:bg-emerald-400/[0.08] dark:ring-emerald-400/20`;
  }
  if (tone === "dark") {
    return `${CARD_BASE} border-white/10 bg-white/[0.03] hover:border-white/20`;
  }
  return `${CARD_BASE} border-black/[0.07] bg-[#fafafa] hover:border-black/15 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20`;
}

export function WebAiPicker({
  value,
  customName,
  customUrl,
  onChangeTarget,
  onChangeCustomName,
  onChangeCustomUrl,
  tone = "auto",
  compact = false,
}: WebAiPickerProps) {
  const { t } = useI18n();
  const dark = tone === "dark";

  const labelClass = dark
    ? "mb-1.5 block text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400"
    : "mb-1.5 block text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400";

  const inputClass = dark
    ? "w-full rounded-xl border border-white/10 bg-ink-900 px-3 py-2 text-[12px] text-slate-100 placeholder:text-slate-600 outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/15"
    : "w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-[12px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-400/15 dark:border-white/10 dark:bg-[#0a101c] dark:text-slate-100 dark:placeholder:text-slate-600";

  return (
    <div className="space-y-2.5">
      <div role="radiogroup" aria-label={t("popup.webAiTitle")} className="grid grid-cols-5 gap-1.5">
        {WEB_AI_TARGETS.map((target) => {
          const active = value === target.id;
          return (
            <label key={target.id} className={cardClass(active, tone)}>
              <input
                type="radio"
                name="webAiTarget"
                value={target.id}
                checked={active}
                onChange={() => onChangeTarget(target.id)}
                className="sr-only"
              />
              {active ? (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              ) : null}
              <WebAiIcon id={target.id} size={compact ? "sm" : "md"} />
              <span
                className={`max-w-full truncate text-[9px] font-medium ${
                  active ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {target.label}
              </span>
            </label>
          );
        })}

        <label className={cardClass(value === "custom", tone)}>
          <input
            type="radio"
            name="webAiTarget"
            value="custom"
            checked={value === "custom"}
            onChange={() => onChangeTarget("custom")}
            className="sr-only"
          />
          {value === "custom" ? (
            <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
          ) : null}
          <WebAiIcon id="custom" size={compact ? "sm" : "md"} />
          <span
            className={`max-w-full truncate text-[9px] font-medium ${
              value === "custom"
                ? "text-slate-900 dark:text-white"
                : "text-slate-500 dark:text-slate-400"
            }`}
            title={t("webai.custom")}
          >
            {t("popup.customCard")}
          </span>
        </label>
      </div>

      {value === "custom" ? (
        <div className="tc-rise space-y-2.5 rounded-xl border border-black/[0.07] bg-white/70 p-2.5 dark:border-white/10 dark:bg-white/[0.02]">
          <div>
            <label htmlFor="custom-web-ai-name" className={labelClass}>
              {t("popup.customName")}
            </label>
            <input
              id="custom-web-ai-name"
              name="customWebAiName"
              type="text"
              autoComplete="off"
              className={inputClass}
              placeholder={t("popup.customNamePlaceholder")}
              value={customName}
              onChange={(event) => onChangeCustomName(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="custom-web-ai-url" className={labelClass}>
              {t("popup.customUrl")}
            </label>
            <input
              id="custom-web-ai-url"
              name="customWebAiUrl"
              type="url"
              spellCheck={false}
              autoComplete="off"
              className={`${inputClass} font-mono`}
              placeholder={t("popup.customUrlPlaceholder")}
              value={customUrl}
              onChange={(event) => onChangeCustomUrl(event.target.value)}
            />
            <p
              className={`mt-1.5 text-[10px] leading-relaxed ${
                dark ? "text-slate-500" : "text-slate-400 dark:text-slate-500"
              }`}
            >
              {t("popup.customHint")}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
