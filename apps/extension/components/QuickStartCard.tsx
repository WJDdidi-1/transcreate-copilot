import { useI18n } from "../lib/i18n";

interface QuickStartCardProps {
  collapsed: boolean;
  onCollapse: () => void;
  onOpenUrl: (url: string) => void;
}

const QUICK_LINKS = [
  { key: "quickStart.openX", url: "https://x.com/home" },
  { key: "quickStart.openReddit", url: "https://www.reddit.com/" },
  { key: "quickStart.openProductHunt", url: "https://www.producthunt.com/" },
] as const;

/**
 * First-run guidance, pinned under the readiness card. Expanded on install,
 * persisted collapsed after "Got it, hide", and reopened from the header `?`.
 */
export function QuickStartCard({ collapsed, onCollapse, onOpenUrl }: QuickStartCardProps) {
  const { t } = useI18n();

  if (collapsed) {
    return null;
  }

  return (
    <section className="tc-rise overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-50/90 via-white to-cyan-50/60 shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)] dark:border-emerald-400/20 dark:from-emerald-400/[0.07] dark:via-white/[0.035] dark:to-cyan-400/[0.04] dark:shadow-none">
      <header className="flex items-start justify-between gap-2 border-b border-black/[0.05] px-3.5 py-2.5 dark:border-white/[0.07]">
        <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-400 text-[10px] font-black text-[#04121b]">
            ?
          </span>
          <div>
            <p className="text-[11.5px] font-semibold leading-tight tracking-tight">
              {t("quickStart.title")}
            </p>
            <p className="text-[9.5px] text-slate-500 dark:text-slate-400">
              {t("quickStart.subtitle")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          className="shrink-0 rounded-lg border border-black/[0.07] bg-white/70 px-2 py-1 text-[9.5px] font-medium text-slate-600 transition hover:bg-white dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]"
        >
          {t("quickStart.hide")}
        </button>
      </header>

      <ol className="space-y-2 px-3.5 py-3">
        <li className="rounded-xl border border-black/[0.06] bg-white/70 px-2.5 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]">
          <p className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-100">
            {t("quickStart.step1.title")}
          </p>
          <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            {t("quickStart.step1.body")}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {QUICK_LINKS.map((link) => (
              <button
                key={link.key}
                type="button"
                onClick={() => onOpenUrl(link.url)}
                className="rounded-lg border border-emerald-500/25 bg-emerald-50 px-2 py-1 text-[9.5px] font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300 dark:hover:bg-emerald-400/15"
              >
                {t(link.key)}
              </button>
            ))}
          </div>
        </li>

        <li className="rounded-xl border border-black/[0.06] bg-white/70 px-2.5 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]">
          <p className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-100">
            {t("quickStart.step2.title")}
          </p>
          <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            {t("quickStart.step2.body")}
          </p>
        </li>

        <li className="rounded-xl border border-black/[0.06] bg-white/70 px-2.5 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]">
          <p className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-100">
            {t("quickStart.step3.title")}
          </p>
          <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            {t("quickStart.step3.body")}
          </p>
          <p className="mt-1">
            <kbd className="rounded border border-black/10 bg-white px-1.5 py-0.5 font-sans text-[9px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              ⌥⇧T / Alt+Shift+T
            </kbd>
          </p>
        </li>
      </ol>
    </section>
  );
}
