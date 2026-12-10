import { describe, expect, it, vi } from "vitest";
import {
  planSilentEngines,
  routeSilently,
  SILENT_ENGINE_ORDER,
  type EngineAttempt,
} from "../lib/engine-router";

describe("silent engine order", () => {
  it("is exactly custom → ollama → browser-ai → local-model", () => {
    expect(SILENT_ENGINE_ORDER).toEqual(["custom", "ollama", "browser-ai", "local-model"]);
  });

  it("plans only available engines, in priority order", () => {
    expect(
      planSilentEngines({ custom: true, ollama: false, browserAi: true, localModel: true }),
    ).toEqual(["custom", "browser-ai", "local-model"]);
    expect(
      planSilentEngines({ custom: false, ollama: true, browserAi: false, localModel: true }),
    ).toEqual(["ollama", "local-model"]);
    expect(
      planSilentEngines({ custom: false, ollama: false, browserAi: false, localModel: false }),
    ).toEqual([]);
  });
});

describe("silent routing", () => {
  it("returns the first successful engine and names it", async () => {
    const outcome = await routeSilently<string>([
      { engine: "local-model", available: true, run: async () => ({ ok: true, data: "local" }) },
      { engine: "custom", available: true, run: async () => ({ ok: true, data: "custom" }) },
    ]);
    expect(outcome).toMatchObject({ ok: true, engine: "custom", data: "custom" });
  });

  it("falls through failures and unavailable engines, keeping notes", async () => {
    const order: string[] = [];
    const attempts: EngineAttempt<string>[] = [
      {
        engine: "custom",
        available: true,
        run: async () => {
          order.push("custom");
          return { ok: false, reason: "bad key" };
        },
      },
      {
        engine: "ollama",
        available: false,
        unavailableReason: "no daemon",
        run: async () => {
          order.push("ollama");
          return { ok: true, data: "ollama" };
        },
      },
      {
        engine: "browser-ai",
        available: true,
        run: async () => {
          order.push("browser");
          return { ok: false, reason: "downloadable" };
        },
      },
      {
        engine: "local-model",
        available: true,
        run: async () => {
          order.push("local");
          return { ok: true, data: "local" };
        },
      },
    ];

    const outcome = await routeSilently(attempts);
    expect(order).toEqual(["custom", "browser", "local"]);
    expect(outcome).toMatchObject({ ok: true, engine: "local-model", data: "local" });
    if (outcome.ok) {
      expect(outcome.notes).toEqual(["bad key", "no daemon", "downloadable"]);
    }
  });

  it("turns a thrown engine into a note and keeps going", async () => {
    const outcome = await routeSilently<string>([
      {
        engine: "custom",
        available: true,
        run: async () => {
          throw new Error("network down");
        },
      },
      { engine: "ollama", available: true, run: async () => ({ ok: true, data: "ok" }) },
    ]);
    expect(outcome).toMatchObject({ ok: true, engine: "ollama" });
    if (outcome.ok) {
      expect(outcome.notes[0]).toContain("network down");
    }
  });

  it("reports a clean failure when every engine fails", async () => {
    const run = vi.fn(async () => ({ ok: false as const, reason: "nope" }));
    const outcome = await routeSilently<string>([
      { engine: "custom", available: true, run },
      { engine: "local-model", available: true, run },
    ]);
    expect(outcome.ok).toBe(false);
    expect(outcome.notes).toEqual(["nope", "nope"]);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("keeps the typed garbled code so the UI can tell it from a network error", async () => {
    const outcome = await routeSilently<string>([
      {
        engine: "custom",
        available: true,
        run: async () => ({ ok: false, reason: "network down" }),
      },
      {
        engine: "local-model",
        available: true,
        run: async () => ({ ok: false, reason: "output looks broken", code: "garbled" }),
      },
    ]);

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe("garbled");
      expect(outcome.notes).toEqual(["network down", "output looks broken"]);
    }
  });
});
