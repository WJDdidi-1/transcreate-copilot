import { describe, expect, it } from "vitest";
import { z } from "zod";
import { extractJson, parseModelJson } from "../src";

const payload = {
  variants: [{ label: "a", text: "hello", whyItWorks: "works" }],
  note: 'braces {like this} and an escaped quote " stay inside the string',
};

describe("extractJson", () => {
  it("parses bare JSON", () => {
    const result = extractJson(JSON.stringify(payload));
    expect(result).toEqual({ ok: true, value: payload });
  });

  it("parses JSON inside a ```json fence", () => {
    const text = "```json\n" + JSON.stringify(payload, null, 2) + "\n```";
    expect(extractJson(text)).toEqual({ ok: true, value: payload });
  });

  it("parses a fence preceded by prose and followed by commentary", () => {
    const text = [
      "Sure! Here is the transcreation.",
      "",
      "```json",
      JSON.stringify(payload),
      "```",
      "",
      "Let me know if you want another angle.",
    ].join("\n");
    expect(extractJson(text)).toEqual({ ok: true, value: payload });
  });

  it("parses a fence with no language tag", () => {
    const text = "Here you go:\n```\n" + JSON.stringify(payload) + "\n```";
    expect(extractJson(text)).toEqual({ ok: true, value: payload });
  });

  it("finds an embedded object surrounded by prose without a fence", () => {
    const text = `Result follows. ${JSON.stringify(payload)} Hope that helps!`;
    expect(extractJson(text)).toEqual({ ok: true, value: payload });
  });

  it("handles nested braces and escaped quotes inside strings", () => {
    const nested = { outer: { inner: 'quote " and } brace' }, list: [{ a: 1 }] };
    const text = `prefix ${JSON.stringify(nested)} suffix`;
    expect(extractJson(text)).toEqual({ ok: true, value: nested });
  });

  it("returns a readable failure for empty or non-JSON output", () => {
    expect(extractJson("   ")).toEqual({
      ok: false,
      message: "Model returned an empty response.",
    });
    const failure = extractJson("I cannot comply with that request.");
    expect(failure.ok).toBe(false);
    if (!failure.ok) {
      expect(failure.message).toContain("did not contain a parseable JSON");
    }
  });

  it("does not mistake unbalanced prose braces for valid JSON", () => {
    expect(extractJson("a { b").ok).toBe(false);
  });
});

describe("parseModelJson", () => {
  const schema = z.object({
    name: z.string().min(1),
    count: z.number().int().nonnegative(),
  });

  it("extracts and validates a valid object", () => {
    const result = parseModelJson('garbage\n```json\n{"name":"ok","count":2}\n```', schema);
    expect(result).toEqual({ ok: true, data: { name: "ok", count: 2 } });
  });

  it("returns invalid_json when no JSON can be extracted", () => {
    const result = parseModelJson("not json at all", schema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("invalid_json");
      expect(result.error.details).toContain("not json");
    }
  });

  it("returns invalid_shape with a readable path when validation fails", () => {
    const result = parseModelJson('{"name":"","count":-1}', schema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("invalid_shape");
      expect(result.error.message).toContain("name");
      expect(result.error.message).toContain("count");
    }
  });

  it("strips unknown keys instead of rejecting model chatter", () => {
    const result = parseModelJson('{"name":"ok","count":1,"extra":true}', schema);
    expect(result).toEqual({ ok: true, data: { name: "ok", count: 1 } });
  });
});
