import { describe, expect, it } from "vitest";
import { GARBLED_OUTPUT_NOTICE, isGarbledOutput } from "../src";

describe("isGarbledOutput", () => {
  it("flags the reported NaN-logit sample", () => {
    expect(isGarbledOutput(`TAUX#*-*'(!3"-"+%`)).toBe(true);
  });

  it("flags the reported punctuation and digit flood", () => {
    expect(isGarbledOutput(`! " # $ % 0-9`)).toBe(true);
  });

  it("flags empty and whitespace-only text", () => {
    expect(isGarbledOutput("")).toBe(true);
    expect(isGarbledOutput("   ")).toBe(true);
    expect(isGarbledOutput("\n\t  \r\n")).toBe(true);
  });

  it("flags short punctuation floods and symbol runs", () => {
    expect(isGarbledOutput("!!!")).toBe(true);
    expect(isGarbledOutput("###???")).toBe(true);
    expect(isGarbledOutput("...")).toBe(true);
    expect(isGarbledOutput("0-9")).toBe(true);
    expect(isGarbledOutput("*#*#*#*#*#")).toBe(true);
    expect(isGarbledOutput("<<<<<<>>>>>>")).toBe(true);
  });

  it("flags emoji-only and number-only output", () => {
    expect(isGarbledOutput("😀😀😀")).toBe(true);
    expect(isGarbledOutput("🔥✨🚀")).toBe(true);
    expect(isGarbledOutput("1234567890")).toBe(true);
  });

  it("accepts normal English prose", () => {
    expect(
      isGarbledOutput(
        "I shipped a small note-taking tool today. It is rough, but it works offline and sync is finally fast.",
      ),
    ).toBe(false);
  });

  it("accepts normal Chinese prose", () => {
    expect(
      isGarbledOutput("我们做了一个小工具，帮独立开发者写更自然的帖子。今天终于上线了，欢迎大家试用。"),
    ).toBe(false);
  });

  it("accepts normal Japanese prose", () => {
    expect(
      isGarbledOutput("小さなメモアプリを作りました。まだ粗いですが、オフラインでも動きます。"),
    ).toBe(false);
  });

  it("accepts normal Korean prose", () => {
    expect(
      isGarbledOutput("작은 메모 도구를 만들었습니다. 아직 거칠지만 오프라인에서도 잘 동작합니다."),
    ).toBe(false);
  });

  it("accepts realistic Reddit and X posts", () => {
    const reddit =
      "I got tired of losing notes between devices, so I built a tiny sync layer. It took three weekends and one bad migration. Happy to share what broke.";
    const x =
      "shipped v0.2 today: 1,240 ms → 380 ms on an M2, no cloud calls. still rough, but the demo finally feels usable.";

    expect(isGarbledOutput(reddit)).toBe(false);
    expect(isGarbledOutput(x)).toBe(false);
  });

  it("keeps a short human reply that mixes one symbol with letters", () => {
    expect(isGarbledOutput("OK!")).toBe(false);
    expect(isGarbledOutput("C++ is fine, but the build is slow.")).toBe(false);
  });

  it("exposes an actionable notice for the UI", () => {
    expect(GARBLED_OUTPUT_NOTICE).toContain("clear the model cache");
    expect(GARBLED_OUTPUT_NOTICE).toContain("Ollama");
  });
});
