import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { scanBannedPhrases } from "@transcreate/core";
import { LAUNCH_FILES, writeLaunchCampaign } from "../src";

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "growth-campaign-"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("launch campaign", () => {
  it("writes one real file per platform plus an index", () => {
    const written = writeLaunchCampaign(tempDir);
    expect(written).toHaveLength(LAUNCH_FILES.length);
    expect(readdirSync(tempDir).sort()).toEqual(
      LAUNCH_FILES.map((file) => file.path).sort(),
    );
    for (const path of written) {
      expect(readFileSync(path, "utf8").length).toBeGreaterThan(200);
    }
  });

  it("keeps every campaign file free of blacklisted AI/marketing phrases", () => {
    writeLaunchCampaign(tempDir);
    for (const file of LAUNCH_FILES) {
      const content = readFileSync(join(tempDir, file.path), "utf8");
      const hits = scanBannedPhrases(content);
      expect(hits, `${file.path}: ${hits.map((hit) => hit.phrase).join(", ")}`).toEqual([]);
    }
  });

  it("covers X, Reddit, Dev.to, V2EX, and 小红书 with a specific question", () => {
    writeLaunchCampaign(tempDir);
    const index = readFileSync(join(tempDir, "README.md"), "utf8");
    for (const platform of ["X / Twitter", "r/SideProject", "r/OpenSource", "Dev.to", "V2EX", "小红书"]) {
      expect(index).toContain(platform);
    }

    for (const file of LAUNCH_FILES.filter((entry) => entry.platform !== "index")) {
      const content = readFileSync(join(tempDir, file.path), "utf8");
      expect(content, file.path).toMatch(/[?？]/);
      expect(content.length, file.path).toBeGreaterThan(400);
    }
  });

  it("keeps each X post within the 280-character limit", () => {
    const thread = LAUNCH_FILES.find((file) => file.path === "x-thread.md");
    expect(thread).toBeDefined();
    const posts = (thread?.content ?? "")
      .split(/\n\n(?=Post \d+:)/)
      .map((block) => block.replace(/^Post \d+:\s*/, "").trim())
      .filter((block) => !block.startsWith("#"));
    expect(posts.length).toBeGreaterThanOrEqual(6);
    for (const post of posts) {
      expect(post.length, post).toBeLessThanOrEqual(280);
    }
  });

  it("declares no invented proof in the index", () => {
    writeLaunchCampaign(tempDir);
    const index = readFileSync(join(tempDir, "README.md"), "utf8");
    expect(index).toContain("No other numbers are asserted");
    expect(index).not.toContain("10x");
  });
});
