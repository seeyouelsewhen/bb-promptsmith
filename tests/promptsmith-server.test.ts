import { describe, expect, it } from "vitest";
import { Promptsmith, type ForkBuilder, type ForkSdk } from "../src/promptsmith-server.js";
import { reviseMessage } from "../src/promptsmith-draft.js";
import { NextMessage, UsageLog } from "../src/usage-log.js";

function fakeSdk(status: Awaited<ReturnType<ForkSdk["status"]>> = "idle", output = "The rewrite.") {
  const calls: unknown[][] = [];
  const state = { status, output, next: 0, context: false, seq: 7 };
  const sdk: ForkSdk = {
    fork: async (args) => (calls.push(["fork", args]), `fork${++state.next}`),
    send: async (id, message) => void calls.push(["send", id, message]),
    status: async () => state.status,
    output: async () => state.output,
    stop: async (id) => void calls.push(["stop", id]),
    archive: async (id) => void calls.push(["archive", id]),
    hasContext: async () => state.context,
    lastSeq: async () => state.seq,
  };
  return { sdk, calls, state };
}
const mk = (sdk: ForkSdk, log = new UsageLog("/dev/null", async () => false)) =>
  new Promptsmith(sdk, log, new NextMessage(log, async () => []));
const machine =
  (research = false, error: string | null = null): ForkBuilder =>
  ({ draft, directives }) => {
    if (error) throw new Error(error);
    return { context: `CTX ${directives.join(",")}`, message: `Draft to rewrite:\n${draft}`, research };
  };

describe("Promptsmith", () => {
  it("forks the thread hidden-style: context agent-only, draft as the first message", async () => {
    const { sdk, calls } = fakeSdk();
    const rewrite = await mk(sdk).start("thr_src", { draft: "fix it", directives: ["sota"] }, machine(true));
    expect(rewrite).toEqual({ forkId: "fork1", research: true, leftAsIs: false });
    expect(calls).toEqual([
      [
        "fork",
        {
          sourceThreadId: "thr_src",
          context: "CTX sota",
          message: "Draft to rewrite:\nfix it",
          title: "Promptsmith rewrite",
        },
      ],
    ]);
  });

  it("refuses a request the machine could not build, without forking", async () => {
    const { sdk, calls } = fakeSdk();
    await expect(
      mk(sdk).start("s", { draft: "x", directives: ["nope"] }, machine(false, "Unknown directive +nope.")),
    ).rejects.toThrow("Unknown directive +nope.");
    expect(calls).toEqual([]);
  });

  it("reports working while the fork runs, the latest answer when it is idle, and failed on an error", async () => {
    const { sdk, state } = fakeSdk();
    const ps = mk(sdk);
    for (const status of ["starting", "active", "pending", "stopping"] as const) {
      state.status = status;
      expect(await ps.answer("f")).toEqual({ status: "working", text: "" });
    }
    state.status = "idle";
    expect(await ps.answer("f")).toEqual({ status: "ready", text: "The rewrite." });
    state.status = "error";
    expect(await ps.answer("f")).toEqual({ status: "failed", text: "The rewrite." });
  });

  it("sends feedback as a revision message, queued behind a running turn", async () => {
    const { sdk, calls } = fakeSdk();
    await mk(sdk).revise("f", "shorter", reviseMessage);
    expect(calls).toEqual([["send", "f", "Revise the previous rewrite using this feedback:\nshorter"]]);
  });

  it("closes a fork by stopping and archiving it; a failing stop does not block the archive", async () => {
    const { sdk, calls } = fakeSdk();
    await mk(sdk).close("f");
    expect(calls).toEqual([
      ["stop", "f"],
      ["archive", "f"],
    ]);
    sdk.stop = async () => Promise.reject(new Error("gone"));
    await mk(sdk).close("g");
    expect(calls.at(-1)).toEqual(["archive", "g"]);
  });

  it("stops the forks of a source thread that went away, and only those", async () => {
    const { sdk, calls } = fakeSdk();
    const ps = mk(sdk);
    await ps.start("a", { draft: "1", directives: [] }, machine());
    await ps.start("a", { draft: "2", directives: [] }, machine());
    await ps.start("b", { draft: "3", directives: [] }, machine());
    calls.length = 0;
    await ps.closeFor("a");
    expect(calls).toEqual([
      ["stop", "fork1"],
      ["stop", "fork2"],
    ]);
    calls.length = 0;
    await ps.closeFor("a");
    expect(calls).toEqual([]);
    await ps.close("fork3");
    await ps.closeFor("b");
    expect(calls.filter((c) => c[0] === "stop")).toEqual([["stop", "fork3"]]);
  });

  it("leaves a short follow-up in a thread with a conversation as written, unless asked or a directive is used", async () => {
    const { sdk, calls, state } = fakeSdk();
    const ps = mk(sdk);
    state.context = true;
    expect(await ps.start("t", { draft: "yes, do that", directives: [] }, machine())).toEqual({
      forkId: null,
      research: false,
      leftAsIs: true,
    });
    expect(calls).toEqual([]);
    expect((await ps.start("t", { draft: "yes, do that", directives: ["sota"] }, machine())).leftAsIs).toBe(false);
    expect(
      (await ps.start("t", { draft: "yes, do that", directives: [], rewriteAnyway: true }, machine())).leftAsIs,
    ).toBe(false);
    expect((await ps.start("t", { draft: "word ".repeat(26), directives: [] }, machine())).leftAsIs).toBe(false);
    state.context = false;
    expect((await ps.start("t", { draft: "yes, do that", directives: [] }, machine())).leftAsIs).toBe(false);
  });

  it("sends a rewrite over the length cap back once to be shortened, then lets it through", async () => {
    const { sdk, calls, state } = fakeSdk("idle", "word ".repeat(100));
    const ps = mk(sdk);
    const { forkId } = await ps.start("t", { draft: "fix the feed", directives: ["sota"] }, machine());
    calls.length = 0;
    expect(await ps.answer(forkId!)).toEqual({ status: "working", text: "" });
    expect(calls).toEqual([["send", forkId, expect.stringContaining("the limit is 80")]]);
    expect((await ps.answer(forkId!)).status).toBe("ready");
    expect(calls).toHaveLength(1);
    state.output = "short";
    await ps.revise(forkId!, "again", reviseMessage);
    state.output = "word ".repeat(100);
    expect((await ps.answer(forkId!)).status).toBe("working");
  });

  it("finish logs the action, waits for the next message, and archives the fork", async () => {
    const { sdk, calls, state } = fakeSdk();
    const entries: unknown[] = [];
    const log = { write: async (e: unknown) => void entries.push(e) } as unknown as UsageLog;
    const messages: { seq: number; text: string }[] = [];
    const next = new NextMessage(log, async () => messages);
    const ps = new Promptsmith(sdk, log, next);
    const { forkId } = await ps.start("t", { draft: "fix the feed", directives: ["sota"] }, machine());
    await ps.finish("t", forkId, "replace", "Fix the feed.", "fix the feed");
    expect(calls.slice(-2)).toEqual([
      ["stop", forkId],
      ["archive", forkId],
    ]);
    await next.seen("t");
    messages.push({ seq: 9, text: "Fix the feed." });
    await next.seen("t");
    expect(entries.map((e) => (e as { type: string }).type)).toEqual(["start", "action", "next-message"]);
    expect(entries.at(-1)).toMatchObject({ outcome: "kept", text: "Fix the feed." });
    expect(state.seq).toBe(7);
  });
});
