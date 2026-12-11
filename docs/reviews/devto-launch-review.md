# Review: Dev.to Launch Article (`campaigns/v0.2-launch/devto-article.md`)

Overall, this draft avoids AI marketing clichés and reads like a real engineering postmortem rather than a translated press release. The opening hook, honest limitations, and closing question fit Dev.to well. The main gaps are a few claims that oversimplify or outrun `auditSocialPost`, a couple of abstract/essay-like phrases, and a code snippet that omits imports and sample output.

## Concrete Suggestions (Line-Level Edits)

### 1. Ground "host editor" in a real target (Line 7)
- **Original:** `It was also about 43 MB, depended on WXT and React, and broke whenever a host editor changed its DOM.`
- **Replacement:** `It was also about 43 MB, depended on WXT and React, and broke whenever Reddit or X changed their editor DOM.`
- **Why:** "Host editor" sounds slightly abstract without context. Naming one or two actual sites makes the failure mode immediately concrete for a developer reader.

### 2. Clarify that `decode_thread_vibe` is dictionary-based up front (Line 17)
- **Original:** `- decode_thread_vibe: slang, sarcasm, subtext, reply angles`
- **Replacement:** `- decode_thread_vibe: known slang, sarcasm markers, and reply angles from a local dictionary`
- **Why:** Right under "Four tools, all local and deterministic," claiming "sarcasm, subtext" without qualification will make skeptical Dev.to readers assume an LLM is hidden somewhere or that the tool overclaims, even though line 48 later adds the caveat.

### 3. Replace the generic section heading (Line 22)
- **Original:** `## The audit is the interesting part`
- **Replacement:** `## How the three-layer audit works`
- **Why:** "The X is the interesting part" reads like a filler essay transition. Dev.to readers scan headings for mechanism.

### 4. Give examples for the translationese rule categories (Line 27)
- **Original:** `2. Translationese rules: paired connectors, essay enumeration, agentless passive, fast-paced-world openers, effort framing.`
- **Replacement:** `2. Translationese rules: paired connectors ("not only... but also"), essay enumeration ("firstly... secondly"), agentless passive, "in today's fast-paced world" openers, and effort framing ("after unremitting efforts").`
- **Why:** The original is a dense list of linguistic labels that most engineers won't recognize on sight. Inline examples show what the linter actually catches.

### 5. Match the scoring formula to `auditSocialPost` (Line 30)
- **Original:** `It returns a score from 0 to 100. Critical issues cost 20 points and always fail the draft, even if the score is high. Warnings cost 6, info costs 0. Pass requires no critical issues and a score of at least 60.`
- **Replacement:** `It returns a score from 0 to 100. Starting from 100, critical issues subtract 20 points, warnings subtract 6, and info subtracts 0, with smaller adjustments for specificity (-14 to +6) and sentence variety (-6 to +4). Pass requires no critical issues and a score of at least 60.`
- **Why:** In `packages/mcp-server/src/tools/audit.ts`, a clean but generic draft does not score 100 because `specificityAdjustment` and `sentenceVarietyAdjustment` shift the total. Leaving them out makes the math inaccurate if a reader inspects the code or runs the tool.

### 6. Make the TypeScript snippet runnable and show real output (Lines 32–37)
- **Original:**
  ```ts
  const result = auditSocialPost({ text: draft, platform: "hackernews" });
  if (!result.pass) {
    // fix result.issues where severity === "critical", then audit again
  }
  ```
- **Replacement:**
  ```ts
  import { auditSocialPost } from "transcreate-mcp-server";

  const result = auditSocialPost({
    text: "Thrilled to announce our game-changing dev tool!",
    platform: "devto",
  });
  // result.pass === false, result.score === 71 (or lower with criticals)
  // result.issues[0] => { id: "ai-cliche", severity: "critical", fix: "..." }
  ```
- **Why:** Dev.to's practitioner culture expects imports and concrete output rather than a bare `if` comment. Using `platform: "devto"` also keeps the example aligned with the article's audience.

### 7. Fix the `node dist/bin.js` path and Skill reference (Line 41)
- **Original:** `Claude Code, OpenCode, and Cursor can launch it with node dist/bin.js. The Skill sits next to it as Markdown and tells the agent to use the audit loop.`
- **Replacement:** `Claude Code, OpenCode, and Cursor can launch it with node packages/mcp-server/dist/bin.js. A companion Agent Skill (packages/skill/transcreate-social/SKILL.md) sits alongside it as Markdown and tells the host agent to run the audit loop.`
- **Why:** `node dist/bin.js` only works from inside `packages/mcp-server/`, which contradicts the repo-root `claude mcp add` command at line 57. Also, "Skill" is capitalized inconsistently between lines 41 and 43.

### 8. Resolve the npm publication contradiction (Line 49)
- **Original:** `- The server runs from the repository today; the npm package is transcreate-mcp-server.`
- **Replacement:** `- The server runs from the repository today; the planned npm package name is transcreate-mcp-server (not published yet).`
- **Why:** Line 49 reads as if `transcreate-mcp-server` is already live on npm, which conflicts with line 60 ("once the npm release lands").

## Claims That Outrun or Oversimplify the Code

- **Line 17 (`decode_thread_vibe`):** Listing "sarcasm, subtext" under "all local and deterministic" without mentioning the dictionary/marker limitation until line 48 overstates what a static lookup can do.
- **Line 30 (Scoring math):** Claiming `100 - 20*critical - 6*warning` omits `specificityAdjustment` (`-14` to `+6`) and `sentenceVarietyAdjustment` (`-6` to `+4`) in `packages/mcp-server/src/tools/audit.ts`.
- **Line 41 (`node dist/bin.js`):** The binary path from the repository root is `packages/mcp-server/dist/bin.js` (or the `transcreate-mcp` bin after install), not `dist/bin.js`.
- **Line 49 vs. Line 60 (npm status):** Line 49 implies `transcreate-mcp-server` is already the npm package, while line 60 states the npm release has not landed yet.

## Phrases That Read as Translated, Over-Formal, or Vague

- **"host editor" (Line 7):** Slightly stiff/abstract; naming a concrete site ("Reddit or X") reads more like a builder talking to peers.
- **"The audit is the interesting part" (Line 22):** Generic essay phrasing; a mechanism-focused heading fits Dev.to better.
- **"paired connectors, essay enumeration, agentless passive, fast-paced-world openers, effort framing" (Line 27):** Reads like an internal taxonomy rather than developer-facing prose; needs brief inline examples.
- **"The Skill sits next to it as Markdown" (Line 41):** "Sits next to it" is vague without the file path, and "Skill" vs. "skill" (Line 43) is inconsistent.

## Verdict

Verdict: publish with edits.
