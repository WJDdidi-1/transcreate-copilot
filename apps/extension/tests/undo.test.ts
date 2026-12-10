import { describe, expect, it } from "vitest";
import {
  createHtmlSnapshot,
  createValueSnapshot,
  isSameSnapshot,
  snapshotDiffersFrom,
  snapshotText,
  textToParagraphHtml,
} from "../lib/undo";

describe("undo snapshots", () => {
  it("restores the exact value and clamps the selection", () => {
    const snapshot = createValueSnapshot("original draft", 4, 99);
    expect(snapshot).toEqual({
      kind: "value",
      value: "original draft",
      selectionStart: 4,
      selectionEnd: "original draft".length,
    });
    expect(snapshotText(snapshot)).toBe("original draft");
  });

  it("keeps contenteditable HTML byte-for-byte", () => {
    const html = '<p>Hello <strong>world</strong></p><p>第二段</p>';
    const snapshot = createHtmlSnapshot(html, "Hello world\n第二段");
    expect(snapshot.kind).toBe("html");
    if (snapshot.kind === "html") {
      expect(snapshot.html).toBe(html);
    }
    expect(snapshotText(snapshot)).toBe("Hello world\n第二段");
  });

  it("compares snapshots structurally", () => {
    expect(isSameSnapshot(createValueSnapshot("a", 1, 1), createValueSnapshot("a", 1, 1))).toBe(
      true,
    );
    expect(isSameSnapshot(createValueSnapshot("a", 1, 1), createValueSnapshot("a", 0, 1))).toBe(
      false,
    );
    expect(isSameSnapshot(createValueSnapshot("a", 0, 0), createHtmlSnapshot("a", "a"))).toBe(
      false,
    );
    expect(isSameSnapshot(createHtmlSnapshot("<p>a</p>", "a"), createHtmlSnapshot("<p>a</p>", "x"))).toBe(
      true,
    );
  });

  it("detects whether an undo would change the current text", () => {
    expect(snapshotDiffersFrom(createValueSnapshot("before", 0, 0), "after")).toBe(true);
    expect(snapshotDiffersFrom(createValueSnapshot("same", 0, 0), "same")).toBe(false);
  });

  it("builds paragraphs for paste/HTML fallbacks without executing markup", () => {
    expect(textToParagraphHtml("one\n\ntwo")).toBe("<p>one</p><p>two</p>");
    expect(textToParagraphHtml("a\nb")).toBe("<p>a<br>b</p>");
    expect(textToParagraphHtml("<script>alert(1)</script>")).toBe(
      "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>",
    );
  });
});
