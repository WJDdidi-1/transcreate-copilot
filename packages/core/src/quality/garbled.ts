/**
 * Detection for unusable model output.
 *
 * Small on-device models occasionally collapse into punctuation/digit noise
 * (`! " # $ % 0-9`, `TAUX#*-*'(!3"-"+%`) when their logits overflow to NaN.
 * That text is never a rewrite, so callers must refuse to put it in a field.
 *
 * The rule is deliberately conservative so real posts in any script survive:
 * - empty or whitespace-only text is garbled;
 * - text with no letters at all (pure punctuation, digits, or emoji) is garbled;
 * - text with too few letters plus either a long ASCII symbol/digit run or an
 *   ASCII punctuation+digit ratio above 45% is garbled.
 *
 * Pure and DOM-free, so it runs in the extension, the offscreen document, and
 * Node-based tests alike.
 */

/** Shown whenever an on-device model returns unusable output. */
export const GARBLED_OUTPUT_NOTICE =
  "Local model output looks broken — clear the model cache and retry, or switch to Ollama / your own API";

/** Any Unicode letter: Latin, Han, Hiragana, Katakana, Hangul, Cyrillic, … */
const LETTER_PATTERN = /\p{L}/gu;

/** ASCII punctuation and digits (not letters, not whitespace). */
const ASCII_SYMBOL_DIGIT_PATTERN = /[\x21-\x2F\x30-\x39\x3A-\x40\x5B-\x60\x7B-\x7E]/gu;

/** Four or more ASCII punctuation/digit characters in a row. */
const ASCII_SYMBOL_RUN_PATTERN = /[\x21-\x2F\x30-\x39\x3A-\x40\x5B-\x60\x7B-\x7E]{4,}/u;

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

/**
 * True when `text` is not plausible human prose in any supported script.
 *
 * Use it before writing a model answer back into a user's composer, and before
 * treating a local generation as a successful engine result.
 */
export function isGarbledOutput(text: string): boolean {
  if (typeof text !== "string" || text.trim().length === 0) {
    return true;
  }

  // Ignore whitespace when measuring density: models often pad garbage with
  // spaces (`! " # $ % 0-9`), and that must not make the noise look safer.
  const visible = text.replace(/\s+/gu, "");
  const total = [...visible].length;
  if (total === 0) {
    return true;
  }

  const letters = countMatches(visible, LETTER_PATTERN);
  const asciiSymbolsAndDigits = countMatches(visible, ASCII_SYMBOL_DIGIT_PATTERN);

  // Emoji-only, punctuation-only, or a bare number. Never a rewritten post.
  if (letters === 0) {
    return true;
  }

  const letterRatio = letters / total;
  const asciiRatio = asciiSymbolsAndDigits / total;

  // "Too few normal letters" is both an absolute and a relative test: four
  // Latin letters inside a wall of symbols (`TAUX#*-*'(!3"-"+%`) still fails.
  const tooFewLetters = letters < 3 || letterRatio < 0.25;
  if (!tooFewLetters) {
    return false;
  }

  const abnormalSymbolRun = ASCII_SYMBOL_RUN_PATTERN.test(visible);
  const highAsciiNoise = asciiRatio > 0.45;
  return abnormalSymbolRun || highAsciiNoise;
}
