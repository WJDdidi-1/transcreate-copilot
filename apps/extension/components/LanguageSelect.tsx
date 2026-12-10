import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

export interface LanguageSelectOption {
  /** Storage value (`auto` or a language code). */
  value: string;
  /** The language's own name, or the localized auto label. */
  nativeName: string;
  /** English name; only rendered when it differs from `nativeName`. */
  englishName?: string;
  /** Optional secondary line, e.g. the detected system language. */
  hint?: string;
}

interface LanguageSelectProps {
  value: string;
  options: LanguageSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  searchPlaceholder: string;
  emptyLabel: string;
  tone?: "auto" | "dark";
  className?: string;
  /** Single-line, right-aligned trigger used by the minimalist popup. */
  compact?: boolean;
  /** Overrides the trigger text, e.g. the resolved language for `auto`. */
  compactLabel?: string;
}

function matches(option: LanguageSelectOption, query: string): boolean {
  if (!query) {
    return true;
  }
  const needle = query.trim().toLowerCase();
  return (
    option.value.toLowerCase().includes(needle) ||
    option.nativeName.toLowerCase().includes(needle) ||
    (option.englishName?.toLowerCase().includes(needle) ?? false)
  );
}

/**
 * A custom, searchable, keyboard-accessible language dropdown.
 *
 * Why not `<select>`: native selects cannot render native + English names,
 * cannot search, and cannot be styled inside the drawer. This one supports
 * arrows, Enter, Escape, outside-click dismissal, and smooth scrolling, and it
 * follows the platform combobox/listbox ARIA pattern.
 */
export function LanguageSelect({
  value,
  options,
  onChange,
  ariaLabel,
  searchPlaceholder,
  emptyLabel,
  tone = "auto",
  className,
  compact = false,
  compactLabel,
}: LanguageSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const listId = useId();

  const autoOption = options.find((option) => option.value === "auto");
  const languages = useMemo(() => options.filter((option) => option.value !== "auto"), [options]);
  const filtered = useMemo(
    () => languages.filter((option) => matches(option, query)),
    [languages, query],
  );
  const visible = useMemo(
    () => (autoOption ? [autoOption, ...filtered] : filtered),
    [autoOption, filtered],
  );
  const selected = options.find((option) => option.value === value) ?? autoOption ?? options[0];

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("touchstart", handlePointer, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("touchstart", handlePointer);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      const index = visible.findIndex((option) => option.value === value);
      setActiveIndex(index >= 0 ? index : 0);
      window.setTimeout(() => searchRef.current?.focus(), 0);
    }
    // `visible` is intentionally not a dependency: it changes with every
    // keystroke and would reset the query while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const active = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    active?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeIndex, open]);

  function choose(option: LanguageSelectOption) {
    onChange(option.value);
    setOpen(false);
    window.setTimeout(() => buttonRef.current?.focus(), 0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => Math.min(current + 1, Math.max(visible.length - 1, 0)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter" && open) {
      event.preventDefault();
      const option = visible[activeIndex];
      if (option) {
        choose(option);
      }
    }
  }

  const triggerTone =
    tone === "dark"
      ? "border-white/10 bg-ink-900 text-slate-100 hover:border-white/20"
      : "border-black/10 bg-white text-slate-900 hover:border-black/20 dark:border-white/10 dark:bg-[#0a101c] dark:text-slate-100 dark:hover:border-white/20";

  const panelTone =
    tone === "dark"
      ? "border-white/10 bg-ink-900 text-slate-100"
      : "border-black/10 bg-white text-slate-900 dark:border-white/10 dark:bg-[#0a101c] dark:text-slate-100";

  const searchTone =
    tone === "dark"
      ? "border-white/10 bg-black/20 text-slate-100 placeholder:text-slate-600"
      : "border-black/10 bg-[#fafafa] text-slate-900 placeholder:text-slate-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder:text-slate-600";

  const optionHover =
    tone === "dark"
      ? "hover:bg-white/[0.06]"
      : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]";

  const mutedTone =
    tone === "dark" ? "text-slate-500" : "text-slate-400 dark:text-slate-500";

  return (
    <div ref={containerRef} className={`relative ${className ?? ""}`} onKeyDown={handleKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => setOpen((current) => !current)}
        className={
          compact
            ? `flex w-full items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/15 ${triggerTone}`
            : `flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/15 ${triggerTone}`
        }
      >
        {compact ? (
          <span className="truncate">{compactLabel ?? selected?.nativeName ?? ""}</span>
        ) : (
          <span className="min-w-0">
            <span className="block truncate text-[12px] font-medium">
              {selected?.nativeName ?? ""}
            </span>
            {selected?.englishName && selected.englishName !== selected.nativeName ? (
              <span className={`block truncate text-[10px] ${mutedTone}`}>
                {selected.englishName}
              </span>
            ) : null}
          </span>
        )}
        <span
          aria-hidden="true"
          className={`shrink-0 text-[10px] transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          ▾
        </span>
      </button>

      {open ? (
        <div
          className={`tc-rise absolute z-[80] mt-1.5 overflow-hidden rounded-xl border shadow-2xl shadow-black/25 ${panelTone} ${
            compact ? "right-0 w-56" : "w-full"
          }`}
        >
          <div className="p-2">
            <input
              ref={searchRef}
              type="search"
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="list"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(autoOption ? 1 : 0);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  event.stopPropagation();
                  const option = visible[activeIndex];
                  if (option) {
                    choose(option);
                  }
                }
              }}
              className={`w-full rounded-lg border px-2.5 py-1.5 text-[12px] outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/15 ${searchTone}`}
            />
          </div>

          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className={`tc-scroll scroll-smooth overflow-y-auto px-1.5 pb-1.5 ${
              compact ? "max-h-44" : "max-h-64"
            }`}
          >
            {visible.map((option, index) => {
              const isSelected = option.value === value;
              const isActive = index === activeIndex;
              return (
                <li key={option.value} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-index={index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(option)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                      isActive ? "bg-cyan-400/10" : optionHover
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-medium">
                        {option.nativeName}
                      </span>
                      {option.englishName && option.englishName !== option.nativeName ? (
                        <span className={`block truncate text-[10px] ${mutedTone}`}>
                          {option.englishName}
                        </span>
                      ) : option.hint ? (
                        <span className={`block truncate text-[10px] ${mutedTone}`}>
                          {option.hint}
                        </span>
                      ) : null}
                    </span>
                    {isSelected ? (
                      <span aria-hidden="true" className="shrink-0 text-[12px] text-emerald-400">
                        ✓
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
            {visible.length === 0 ? (
              <li className={`px-2.5 py-3 text-[11px] ${mutedTone}`}>{emptyLabel}</li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
