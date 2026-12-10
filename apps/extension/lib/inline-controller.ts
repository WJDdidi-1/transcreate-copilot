import {
  isGarbledOutput,
  languageEnglishName,
  type PlatformId,
  type PlatformRule,
  type TranscreateTone,
} from "@transcreate/core";
import { browser } from "wxt/browser";
import type { DirectEngineId, LocalModelProgress } from "./engine-contract";
import { sendBackground, describeError, type InlineProgressMessage } from "./messaging";
import {
  captureUndoSnapshot,
  focusedEditable,
  isCaretAtEnd,
  isSupportedEditable,
  lastTrackedEditable,
  readEditableText,
  replaceEditableText,
  restoreUndoSnapshot,
  textBeforeCaret,
  trackFocus,
  type SupportedEditable,
} from "./insert";
import { systemLanguageTag, systemLanguageTags } from "./i18n";
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  normalizeSettings,
  toPublicSettings,
  type PublicSettings,
} from "./settings";
import { matchesShortcut, parseShortcut } from "./shortcut";
import { matchTextTrigger, type TriggerMatch } from "./triggers";
import { resolveTargetLanguage } from "./target-language";
import type { UndoSnapshot } from "./undo";

export interface InlineAnchor {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export type InlinePhase = "idle" | "loading" | "result" | "error";

export interface InlineState {
  phase: InlinePhase;
  /** Anchor of the currently focused field, for the micro icon. */
  anchor: InlineAnchor | null;
  /** Anchor of the field the result belongs to, for the result bar. */
  barAnchor: InlineAnchor | null;
  fieldFocused: boolean;
  variants: string[];
  activeIndex: number;
  tone: TranscreateTone;
  engine?: DirectEngineId;
  progress?: LocalModelProgress;
  error?: string;
  notes: string[];
  originalText: string;
  targetLangName: string;
  canUndo: boolean;
  shortcutLabel: string;
}

const INITIAL_STATE: InlineState = {
  phase: "idle",
  anchor: null,
  barAnchor: null,
  fieldFocused: false,
  variants: [],
  activeIndex: 0,
  tone: "casual",
  notes: [],
  originalText: "",
  targetLangName: "English",
  canUndo: false,
  shortcutLabel: "Alt+T",
};

function anchorOf(element: HTMLElement): InlineAnchor | null {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return null;
  }
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

function shortcutLabelOf(shortcut: string): string {
  const parsed = parseShortcut(shortcut);
  return parsed.ok ? parsed.label : "Alt+T";
}

/**
 * Owns every page-level listener for the in-place engine and exposes an
 * immutable snapshot for the React overlay. It lives outside React so keydown
 * and focus tracking never depend on a render cycle.
 */
export class InlineRewriteController {
  private state: InlineState = INITIAL_STATE;
  private readonly listeners = new Set<() => void>();
  private settings: PublicSettings | null = null;
  private field: SupportedEditable | null = null;
  private snapshot: UndoSnapshot | null = null;
  private activePlatform: PlatformId;
  private requestId = 0;
  private frame = 0;
  private readonly cleanups: (() => void)[] = [];

  constructor(
    private readonly platform: PlatformRule,
    private readonly shadowHost: HTMLElement,
  ) {
    this.activePlatform = platform.id;
  }

  getSnapshot = (): InlineState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setState(patch: Partial<InlineState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }

  start(): void {
    void this.loadPublicSettings();

    this.cleanups.push(trackFocus());
    this.cleanups.push(this.onFocusIn(), this.onFocusOut(), this.onKeyDown());
    this.cleanups.push(this.onViewportChange(), this.onStorage(), this.onRuntimeMessage());
  }

  destroy(): void {
    for (const cleanup of this.cleanups) {
      cleanup();
    }
    this.cleanups.length = 0;
    this.listeners.clear();
  }

  private async loadPublicSettings(): Promise<void> {
    try {
      const settings = await loadSettings();
      this.applySettings(settings);
    } catch {
      this.settings = toPublicSettings(
        DEFAULT_SETTINGS,
        systemLanguageTag(),
        systemLanguageTags(),
      );
    }
  }

  private applySettings(settings: Parameters<typeof toPublicSettings>[0]): void {
    this.settings = toPublicSettings(settings, systemLanguageTag(), systemLanguageTags());
    this.setState({ shortcutLabel: shortcutLabelOf(this.settings.shortcut) });
  }

  private refreshAnchor(): void {
    if (this.frame) {
      return;
    }
    this.frame = window.requestAnimationFrame(() => {
      this.frame = 0;
      const field = this.field;
      if (field?.isConnected) {
        this.setState({ anchor: anchorOf(field) });
      }
      if (this.state.barAnchor) {
        const barField = this.field;
        if (barField?.isConnected) {
          const next = anchorOf(barField);
          if (next) {
            this.setState({ barAnchor: next });
          }
        }
      }
    });
  }

  private onFocusIn(): () => void {
    const handler = (event: FocusEvent) => {
      if (event.composedPath().includes(this.shadowHost)) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element) || !isSupportedEditable(target)) {
        return;
      }
      this.field = target;
      const settings = this.settings;
      this.setState({
        phase: "idle",
        fieldFocused: true,
        anchor: anchorOf(target),
        barAnchor: null,
        variants: [],
        activeIndex: 0,
        error: undefined,
        notes: [],
        canUndo: false,
        tone: settings?.defaultTone ?? "casual",
      });
      this.snapshot = null;
    };
    document.addEventListener("focusin", handler, true);
    return () => document.removeEventListener("focusin", handler, true);
  }

  private onFocusOut(): () => void {
    const handler = (event: FocusEvent) => {
      if (event.composedPath().includes(this.shadowHost)) {
        return;
      }
      window.setTimeout(() => {
        const active = document.activeElement;
        if (this.shadowHost.contains(active)) {
          // Clicking the overlay keeps the field logically focused.
          return;
        }
        if (active instanceof Element && isSupportedEditable(active)) {
          // A focusout from a transient element must not hide the field anchor
          // while focus already moved to another supported composer.
          this.field = active;
          this.setState({ fieldFocused: true, anchor: anchorOf(active) });
          return;
        }
        this.setState({ fieldFocused: false, anchor: null });
      }, 0);
    };
    document.addEventListener("focusout", handler, true);
    return () => document.removeEventListener("focusout", handler, true);
  }

  private onKeyDown(): () => void {
    const handler = (event: KeyboardEvent) => {
      if (event.composedPath().includes(this.shadowHost)) {
        return;
      }
      const field = focusedEditable();
      if (!field) {
        return;
      }

      const settings = this.settings;
      if (settings) {
        const parsed = parseShortcut(settings.shortcut);
        if (parsed.ok && matchesShortcut(event, parsed.shortcut)) {
          event.preventDefault();
          event.stopPropagation();
          void this.rewriteWholeField(field);
          return;
        }
      }

      if (event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }

      const separator = event.key === " " ? " " : event.key === "Enter" ? "\n" : null;
      if (!separator || !isCaretAtEnd(field)) {
        return;
      }

      const candidate = `${textBeforeCaret(field)}${separator}`;
      const match = matchTextTrigger(candidate, settings?.triggers);
      if (!match) {
        return;
      }

      // Stop the space from reaching the composer and the Enter from submitting.
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      void this.runTrigger(field, match);
    };
    document.addEventListener("keydown", handler, true);
    return () => document.removeEventListener("keydown", handler, true);
  }

  private onViewportChange(): () => void {
    const schedule = () => this.refreshAnchor();
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      document.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      if (this.frame) {
        window.cancelAnimationFrame(this.frame);
        this.frame = 0;
      }
    };
  }

  private onStorage(): () => void {
    const handler = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string,
    ): void => {
      if (areaName !== "local" || !(SETTINGS_STORAGE_KEY in changes)) {
        return;
      }
      this.applySettings(normalizeSettings(changes[SETTINGS_STORAGE_KEY]?.newValue));
    };
    browser.storage.onChanged.addListener(handler);
    return () => browser.storage.onChanged.removeListener(handler);
  }

  private onRuntimeMessage(): () => void {
    const handler = (message: unknown) => {
      if (typeof message !== "object" || message === null) {
        return;
      }
      const candidate = message as Partial<InlineProgressMessage>;
      if (candidate.type !== "inline:progress" || !candidate.progress) {
        return;
      }
      if (this.state.phase !== "loading") {
        return;
      }
      this.setState({ progress: candidate.progress });
    };
    browser.runtime.onMessage.addListener(handler);
    return () => browser.runtime.onMessage.removeListener(handler);
  }

  private toneFor(match: TriggerMatch | null, settings: PublicSettings): TranscreateTone {
    const configured = match?.rule.tone;
    if (configured && configured !== "default") {
      return configured;
    }
    return settings.defaultTone;
  }

  private platformFor(match: TriggerMatch | null): PlatformId {
    const configured = match?.rule.platform;
    if (configured && configured !== "auto") {
      return configured;
    }
    return this.platform.id;
  }

  private targetLanguage(platformId: PlatformId) {
    const override = this.settings?.targetLang ?? "auto";
    return resolveTargetLanguage({
      override,
      pageLang: document.documentElement.lang,
      platformId,
    });
  }

  /** Strip the token, then send the remaining draft for a silent rewrite. */
  private async runTrigger(field: SupportedEditable, match: TriggerMatch): Promise<void> {
    const settings = this.settings;
    if (!settings) {
      return;
    }
    replaceEditableText(field, match.draft);
    this.snapshot = captureUndoSnapshot(field);
    await this.requestRewrite({
      field,
      draft: match.draft,
      tone: this.toneFor(match, settings),
      platformId: this.platformFor(match),
    });
  }

  /** The keyboard shortcut and micro icon rewrite the whole field. */
  async rewriteWholeField(field?: SupportedEditable): Promise<void> {
    const settings = this.settings;
    const target =
      field ??
      focusedEditable() ??
      lastTrackedEditable() ??
      (document.activeElement instanceof Element && isSupportedEditable(document.activeElement)
        ? document.activeElement
        : null);
    if (!target || !settings) {
      return;
    }

    const draft = readEditableText(target);
    if (!draft.trim()) {
      this.setState({
        phase: "error",
        error: "inline.empty",
        barAnchor: anchorOf(target),
        originalText: "",
        tone: settings.defaultTone,
        targetLangName: this.targetLanguage(this.platform.id).name,
        canUndo: false,
      });
      return;
    }

    this.snapshot = captureUndoSnapshot(target);
    await this.requestRewrite({
      field: target,
      draft,
      tone: settings.defaultTone,
      platformId: this.platform.id,
    });
  }

  private async requestRewrite(options: {
    field: SupportedEditable;
    draft: string;
    tone: TranscreateTone;
    platformId: PlatformId;
  }): Promise<void> {
    const settings = this.settings;
    if (!settings) {
      return;
    }

    const requestId = ++this.requestId;
    this.activePlatform = options.platformId;
    const target = this.targetLanguage(options.platformId);
    const anchor = anchorOf(options.field);

    this.setState({
      phase: "loading",
      anchor,
      barAnchor: anchor,
      fieldFocused: true,
      variants: [],
      activeIndex: 0,
      tone: options.tone,
      engine: undefined,
      progress: undefined,
      error: undefined,
      notes: [],
      originalText: options.draft.trim(),
      targetLangName: target.name,
      canUndo: true,
    });

    const response = await sendBackground({
      type: "rewrite:inline",
      input: {
        sourceText: options.draft.trim(),
        sourceLang: settings.nativeLangName || languageEnglishName(settings.nativeLang),
        targetPlatform: options.platformId,
        tone: options.tone,
        targetLang: target.name,
        personaBio: settings.personaBio || undefined,
      },
    });

    if (requestId !== this.requestId) {
      return;
    }

    if (!response.ok) {
      this.setState({
        phase: "error",
        error:
          response.error.kind === "garbled" ? "inline.garbled" : describeError(response.error),
        canUndo: true,
      });
      return;
    }

    if (response.data.kind === "error") {
      this.setState({
        phase: "error",
        error: response.data.code === "garbled" ? "inline.garbled" : response.data.reason,
        notes: response.data.notes,
        canUndo: true,
      });
      return;
    }

    // The guard runs before anything touches the composer: a garbled variant
    // is dropped, and the field keeps the user's original draft untouched.
    const variants = response.data.data.variants
      .map((variant) => variant.text)
      .filter((text) => text.length > 0 && !isGarbledOutput(text));
    const first = variants[0];
    if (!first) {
      this.setState({
        phase: "error",
        error: "inline.garbled",
        notes: response.data.notes,
        canUndo: true,
      });
      return;
    }

    if (options.field.isConnected) {
      replaceEditableText(options.field, first);
    }

    this.setState({
      phase: "result",
      variants,
      activeIndex: 0,
      engine: response.data.engine,
      progress: undefined,
      notes: response.data.notes,
      barAnchor: anchorOf(options.field) ?? anchor,
      canUndo: true,
    });
  }

  async triggerFocused(): Promise<void> {
    await this.rewriteWholeField(focusedEditable() ?? lastTrackedEditable() ?? undefined);
  }

  async retry(): Promise<void> {
    const field = this.field ?? lastTrackedEditable();
    if (!field) {
      return;
    }
    const draft = this.state.originalText || readEditableText(field);
    if (!this.snapshot) {
      this.snapshot = captureUndoSnapshot(field);
    }
    await this.requestRewrite({
      field,
      draft,
      tone: this.state.tone,
      platformId: this.activePlatform,
    });
  }

  async selectVariant(index: number): Promise<void> {
    const field = this.field ?? lastTrackedEditable();
    const text = this.state.variants[index];
    if (!field || !text || isGarbledOutput(text)) {
      return;
    }
    replaceEditableText(field, text);
    this.setState({
      activeIndex: index,
      barAnchor: anchorOf(field) ?? this.state.barAnchor,
    });
  }

  async changeTone(tone: TranscreateTone): Promise<void> {
    const field = this.field ?? lastTrackedEditable();
    if (!field) {
      return;
    }
    const draft = this.state.originalText || readEditableText(field);
    if (!this.snapshot) {
      this.snapshot = captureUndoSnapshot(field);
    }
    await this.requestRewrite({
      field,
      draft,
      tone,
      platformId: this.activePlatform,
    });
  }

  undo(): void {
    const field = this.field ?? lastTrackedEditable();
    if (field && this.snapshot) {
      restoreUndoSnapshot(field, this.snapshot);
    }
    this.snapshot = null;
    this.setState({
      phase: "idle",
      variants: [],
      activeIndex: 0,
      progress: undefined,
      error: undefined,
      notes: [],
      barAnchor: null,
      canUndo: false,
    });
  }

  dismiss(): void {
    this.snapshot = null;
    this.setState({
      phase: "idle",
      variants: [],
      activeIndex: 0,
      progress: undefined,
      error: undefined,
      notes: [],
      barAnchor: null,
      canUndo: false,
    });
  }
}
