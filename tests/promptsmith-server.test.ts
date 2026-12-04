import { describe, expect, it } from "vitest";
import { Promptsmith, type ForkBuilder, type ForkSdk } from "../src/promptsmith-server.js";
import { reviseMessage } from "../src/promptsmith-draft.js";

function fakeSdk(status: Awaited<ReturnType<ForkSdk["status"]>> = "idle", output = "The rewrite.") {
  const calls: unknown[][] = [];
  const state = { status, output, next: 0 };
  const sdk: ForkSdk = {
    fork: async (args) => (calls.push(["fork", args]), `fork${++state.next}`),
    send: async (id, message) => void calls.push(["send", id, message]),
    status: async () => state.status,
    output: async () => state.output,
    stop: async (id) => void calls.push(["stop", id]),
    archive: async (id) => void calls.push(["archive", id]),
  };
  return { sdk, calls, state };
}
const machine =
  (research = false, error: string | null = null): ForkBuilder =>
  ({ draft, directives }) => {
    if (error) throw new Error(error);
    return { context: `CTX ${directives.join(",")}`, message: `Draft to rewrite:\n${draft}`, research };
  };

describe("Promptsmith", () => {
  it("forks the thread hidden-style: context agent-only, draft as the first message", async () => {
    const { sdk, calls } = fakeSdk();
    const rewrite = await new Promptsmith(sdk).start(
      "thr_src",
      { draft: "fix it", directives: ["sota"] },
      machine(true),
    );
    expect(rewrite).toEqual({ forkId: "fork1", research: true });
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
      new Promptsmith(sdk).start("s", { draft: "x", directives: ["nope"] }, machine(false, "Unknown directive +nope.")),
    ).rejects.toThrow("Unknown directive +nope.");
    expect(calls).toEqual([]);
  });

  it("reports working while the fork runs, the latest answer when it is idle, and failed on an error", async () => {
    const { sdk, state } = fakeSdk();
    const ps = new Promptsmith(sdk);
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
    await new Promptsmith(sdk).revise("f", "shorter", reviseMessage);
    expect(calls).toEqual([["send", "f", "Revise the previous rewrite using this feedback:\nshorter"]]);
  });

  it("closes a fork by stopping and archiving it; a failing stop does not block the archive", async () => {
    const { sdk, calls } = fakeSdk();
    await new Promptsmith(sdk).close("f");
    expect(calls).toEqual([
      ["stop", "f"],
      ["archive", "f"],
    ]);
    sdk.stop = async () => Promise.reject(new Error("gone"));
    await new Promptsmith(sdk).close("g");
    expect(calls.at(-1)).toEqual(["archive", "g"]);
  });

  it("stops the forks of a source thread that went away, and only those", async () => {
    const { sdk, calls } = fakeSdk();
    const ps = new Promptsmith(sdk);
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
});
