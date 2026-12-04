import { describe, expect, it } from "vitest";
import {
  isRewriteFork,
  leadingDirectives,
  reviseMessage,
  rewriteOf,
  toggleDirective,
} from "../src/promptsmith-draft.js";
import { parseDraft } from "../src/promptsmith.js";

describe("leadingDirectives", () => {
  it("agrees with the server's parseDraft", () => {
    for (const text of ["+sota  +terse fix +1 bug", "+1 on this", "+sota", "+sota +sota  x", "  +a b", "plain"])
      expect(leadingDirectives(text)).toEqual(parseDraft(text));
  });
});

describe("toggleDirective", () => {
  it("adds a directive in front, drops it again, and keeps later + words", () => {
    expect(toggleDirective("fix +1 bug", "sota")).toBe("+sota fix +1 bug");
    expect(toggleDirective("+sota fix", "terse")).toBe("+sota +terse fix");
    expect(toggleDirective("+sota +terse fix", "sota")).toBe("+terse fix");
    expect(toggleDirective("+sota", "sota")).toBe("");
  });
});

describe("rewriteOf", () => {
  it("uses the fenced markdown block, else the trimmed answer", () => {
    expect(rewriteOf("Here:\n```markdown\nDo the task.\n```\nbye")).toEqual({ text: "Do the task." });
    expect(rewriteOf("  Do it.  ")).toEqual({ text: "Do it." });
  });
  it("refuses empty and shell-shortcut text", () => {
    expect(rewriteOf("  ")).toEqual({ refusal: "The rewrite is empty." });
    expect(rewriteOf("!rm -rf build")).toMatchObject({ refusal: expect.stringContaining("shell command") });
    expect(rewriteOf("!!ls")).toMatchObject({ refusal: expect.stringContaining("shell command") });
  });
});

describe("reviseMessage", () => {
  it("words a revision like the original", () => {
    expect(reviseMessage("shorter")).toBe("Revise the previous rewrite using this feedback:\nshorter");
  });
});

describe("isRewriteFork", () => {
  it("knows a fork by its daemon session name, with or without the bb tag and the collision suffix", () => {
    expect(isRewriteFork("[bb] Promptsmith rewrite")).toBe(true);
    expect(isRewriteFork("[bb] Promptsmith rewrite (01a23c51)")).toBe(true);
    expect(isRewriteFork("Promptsmith rewrite")).toBe(true);
    expect(isRewriteFork("[bb] Promptsmith rewrite notes")).toBe(false);
    expect(isRewriteFork("[bb] my Promptsmith rewrite")).toBe(false);
    expect(isRewriteFork(null)).toBe(false);
  });
});
