import type { WebAiSelectionId } from "../lib/settings";

interface WebAiIconProps {
  id: WebAiSelectionId;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Small, self-contained brand marks for the four web-AI targets.
 *
 * They are drawn inline (no image assets, no network requests) because the
 * popup must look identical offline and inside a shadow root. Each mark sits on
 * a tinted rounded tile so the radio cards read as recognizable icons at 14px.
 */
export function WebAiIcon({ id, size = "md", className }: WebAiIconProps) {
  const tile =
    size === "sm" ? "h-5 w-5 rounded-[7px]" : "h-7 w-7 rounded-[9px]";
  const glyph = size === "sm" ? "h-3 w-3" : "h-4 w-4";
  const base = `grid shrink-0 place-items-center shadow-sm ${tile} ${className ?? ""}`;

  switch (id) {
    case "chatgpt":
      return (
        <span className={`${base} bg-gradient-to-br from-teal-600 to-emerald-700 text-white`}>
          <svg viewBox="0 0 24 24" className={glyph} aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round">
              <ellipse cx="12" cy="12" rx="8" ry="3.6" />
              <ellipse cx="12" cy="12" rx="8" ry="3.6" transform="rotate(60 12 12)" />
              <ellipse cx="12" cy="12" rx="8" ry="3.6" transform="rotate(120 12 12)" />
            </g>
          </svg>
        </span>
      );
    case "gemini":
      return (
        <span className={`${base} bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-600 text-white`}>
          <svg viewBox="0 0 24 24" className={glyph} aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 2.4c.75 4.9 3.7 7.85 8.6 8.6.28.04.28.44 0 .48-4.9.75-7.85 3.7-8.6 8.6-.04.28-.44.28-.48 0-.75-4.9-3.7-7.85-8.6-8.6-.28-.04-.28-.44 0-.48 4.9-.75 7.85-3.7 8.6-8.6.04-.28.44-.28.48 0Z"
            />
          </svg>
        </span>
      );
    case "claude":
      return (
        <span className={`${base} bg-gradient-to-br from-orange-500 to-rose-600 text-white`}>
          <svg viewBox="0 0 24 24" className={glyph} aria-hidden="true">
            <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <path d="M12 3.4v17.2M4.55 7.7l14.9 8.6M19.45 7.7l-14.9 8.6" />
              <path d="M12 6.4v11.2M6.95 9.1l10.1 5.8M17.05 9.1 6.95 14.9" opacity=".55" />
            </g>
          </svg>
        </span>
      );
    case "deepseek":
      return (
        <span className={`${base} bg-gradient-to-br from-blue-500 to-cyan-600 text-white`}>
          <svg viewBox="0 0 24 24" className={glyph} aria-hidden="true">
            <path
              fill="currentColor"
              d="M3.1 12.6c2.2.2 3.7-.5 4.8-1.9 1.2-1.5 2.8-2.4 5-2.4 3.6 0 6.2 2.4 6.2 5.4 0 3.1-2.7 5.2-6.4 5.2-3.9 0-6.9-2.1-8.3-5.3Z"
              opacity=".95"
            />
            <path
              fill="currentColor"
              d="M17.4 9.2 21 7.1c.4-.2.8.2.6.6l-1.6 3.5.5 2.2-2.4-1.2-1.6-1.5.9-1.5Z"
            />
            <circle cx="9.1" cy="12.6" r=".8" fill="#0b1220" />
          </svg>
        </span>
      );
    case "custom":
      return (
        <span className={`${base} bg-gradient-to-br from-slate-500 to-slate-700 text-white`}>
          <svg viewBox="0 0 24 24" className={glyph} aria-hidden="true">
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              d="M12 5.5v13M5.5 12h13"
            />
          </svg>
        </span>
      );
  }
}
