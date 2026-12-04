import { mkdtempSync, readFileSync, statSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NextMessage, outcomeOf, UsageLog } from "../src/usage-log.js";

const dir = () => join(mkdtempSync(join(tmpdir(), "log-")), "sub", "rewrites.jsonl");

describe("UsageLog", () => {
  it("writes nothing while it is off", async () => {
    const file = dir();
    await new UsageLog(file, async () => false).write({ type: "revision", fork: "f", feedback: "x" });
    expect(existsSync(file)).toBe(false);
  });

  it("appends one JSON line per entry to a file only the user can read", async () => {
    const file = dir();
    const log = new UsageLog(file, async () => true);
    await log.write({ type: "revision", fork: "f", feedback: "shorter" });
    await log.write({ type: "left-as-is", thread: "t", draft: "yes" });
    const lines = readFileSync(file, "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(lines).toMatchObject([
      { type: "revision", feedback: "shorter" },
      { type: "left-as-is", draft: "yes" },
    ]);
    expect(typeof lines[0].at).toBe("string");
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(statSync(join(file, "..")).mode & 0o777).toBe(0o700);
  });

  it("does not throw when the file cannot be written", async () => {
    await expect(
      new UsageLog("/proc/nope/x.jsonl", async () => true).write({ type: "left-as-is", thread: "t", draft: "d" }),
    ).resolves.toBeUndefined();
  });
});

describe("outcomeOf", () => {
  it("tells kept, edited and rewritten apart after Replace draft", () => {
    const shown = "Fix the feed so it never drops items and add a test.";
    expect(outcomeOf("replace", shown, "  Fix the feed so it never   drops items and add a test. ")).toBe("kept");
    expect(outcomeOf("replace", shown, "Fix the feed so it never drops items.")).toBe("edited");
    expect(outcomeOf("replace", shown, "Why is the build red?")).toBe("rewrote-it");
  });
  it("after Send, a message on the same point means the rewrite missed", () => {
    const shown = "Fix the feed so it never drops items.";
    expect(outcomeOf("send", shown, "No, fix the feed so it never drops items")).toBe("same-point");
    expect(outcomeOf("send", shown, "Now deploy it")).toBe("moved-on");
  });
  it("after a dismissal, compares with the draft", () => {
    expect(outcomeOf("dismiss", "fix the feed", "fix the feed please")).toBe("sent-draft");
    expect(outcomeOf("dismiss", "fix the feed", "something else entirely")).toBe("other");
  });
});

describe("NextMessage", () => {
  it("skips the sent rewrite itself and logs the message after it, once", async () => {
    const written: unknown[] = [];
    const log = { write: async (e: unknown) => void written.push(e) } as unknown as UsageLog;
    const messages = [{ seq: 5, text: "Fix the feed." }];
    const next = new NextMessage(log, async () => messages);
    next.expect("t", { fork: "f", action: "send", shown: "Fix the feed.", afterSeq: 4 });
    await next.seen("t");
    expect(written).toEqual([]);
    messages.push({ seq: 9, text: "Now deploy it" });
    await next.seen("t");
    await next.seen("t");
    expect(written).toEqual([
      { type: "next-message", fork: "f", thread: "t", text: "Now deploy it", outcome: "moved-on" },
    ]);
  });
});
