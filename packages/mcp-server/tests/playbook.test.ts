import { describe, expect, it } from "vitest";
import { getPlatformPlaybook } from "../src/tools/playbook.js";
import { platformIdSchema, postTypeSchema } from "../src/types.js";

describe("get_platform_playbook", () => {
  it("returns the full contract for every platform and post type", () => {
    for (const platform of platformIdSchema.options) {
      for (const postType of postTypeSchema.options) {
        const playbook = getPlatformPlaybook({ platform, postType });
        expect(playbook.platform).toBe(platform);
        expect(playbook.postType).toBe(postType);
        expect(playbook.platformName.length).toBeGreaterThan(0);
        expect(playbook.narrativeStructure.length).toBeGreaterThanOrEqual(3);
        expect(playbook.formattingRhythm.length).toBeGreaterThanOrEqual(3);
        expect(playbook.communityTaboos.length).toBeGreaterThanOrEqual(3);
        expect(playbook.hooks).toHaveLength(5);
        expect(new Set(playbook.hooks).size).toBe(5);
        expect(playbook.notes.length).toBeGreaterThan(0);
      }
    }
  });

  it("has specific HN and Dev.to guidance", () => {
    const hn = getPlatformPlaybook({ platform: "hackernews", postType: "launch" });
    expect(hn.narrativeStructure.join(" ")).toContain("Show HN");
    expect(hn.communityTaboos.join(" ").toLowerCase()).toContain("signup wall");

    const devto = getPlatformPlaybook({ platform: "devto", postType: "launch" });
    expect(devto.formattingRhythm.join(" ").toLowerCase()).toContain("tags");
    expect(devto.communityTaboos.join(" ").toLowerCase()).toContain("affiliate");
  });

  it("rejects invalid platform or post type and missing input", () => {
    expect(() =>
      getPlatformPlaybook({ platform: "myspace", postType: "launch" } as never),
    ).toThrow();
    expect(() =>
      getPlatformPlaybook({ platform: "reddit", postType: "essay" } as never),
    ).toThrow();
    expect(() => getPlatformPlaybook({ platform: "reddit" } as never)).toThrow();
  });

  it("is deterministic", () => {
    const first = getPlatformPlaybook({ platform: "x", postType: "build_in_public" });
    const second = getPlatformPlaybook({ platform: "x", postType: "build_in_public" });
    expect(second).toEqual(first);
  });
});
