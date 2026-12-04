// Promptsmith on the bb server: the rewrite runs in a seeded aside fork of the thread, the way bb's side chat does. The fork is a hidden bb thread
// (same conversation, same provider, same tools, any web search the user has), owned by the source thread so bb archives it with it. It is told to produce
// only the rewritten prompt; the popup shows it with bb's own ThreadChat, and Replace draft / Send / Revise read its latest answer from here.
import { FORK_TITLE } from "./promptsmith-draft.js";

export type ForkStatus = "working" | "ready" | "failed";
export interface ForkAnswer {
  status: ForkStatus;
  /** The latest assistant reply of the fork; empty until it has one. */
  text: string;
}

/** The part of the bb SDK the fork uses. */
export interface ForkSdk {
  fork(args: { sourceThreadId: string; context: string; message: string; title: string }): Promise<string>;
  send(threadId: string, message: string): Promise<void>;
  status(threadId: string): Promise<"active" | "error" | "idle" | "pending" | "starting" | "stopping">;
  output(threadId: string): Promise<string>;
  /** Interrupts a running turn. */
  stop(threadId: string): Promise<void>;
  archive(threadId: string): Promise<void>;
}

/** Builds the agent-only context and the first message of a rewrite from the directive files; throws a readable message when a file is missing or broken. */
export type ForkBuilder = (input: { draft: string; directives: string[] }) => {
  context: string;
  message: string;
  research: boolean;
};

export interface Rewrite {
  forkId: string;
  /** A directive asked for research: the fork may search. */
  research: boolean;
}

const WORKING = new Set(["active", "pending", "starting", "stopping"]);

export class Promptsmith {
  /** Open rewrite forks by source thread, so a source that goes away takes them with it. */
  private forks = new Map<string, Set<string>>();

  constructor(private readonly sdk: ForkSdk) {}

  /** Starts a rewrite: forks the thread with the instructions as agent-only context and the draft as the first message. */
  async start(
    sourceThreadId: string,
    input: { draft: string; directives: string[] },
    build: ForkBuilder,
  ): Promise<Rewrite> {
    const built = build(input);
    const forkId = await this.sdk.fork({
      sourceThreadId,
      context: built.context,
      message: built.message,
      title: FORK_TITLE,
    });
    const open = this.forks.get(sourceThreadId) ?? new Set<string>();
    open.add(forkId);
    this.forks.set(sourceThreadId, open);
    return { forkId, research: built.research };
  }

  /** The fork's state and its latest answer: what Replace draft and Send use. */
  async answer(forkId: string): Promise<ForkAnswer> {
    const status = await this.sdk.status(forkId);
    if (status === "error") return { status: "failed", text: await this.sdk.output(forkId).catch(() => "") };
    if (WORKING.has(status)) return { status: "working", text: "" };
    return { status: "ready", text: await this.sdk.output(forkId) };
  }

  /** Asks the fork to revise its answer. A fork that is still working queues the feedback. */
  async revise(forkId: string, feedback: string, message: (feedback: string) => string): Promise<void> {
    await this.sdk.send(forkId, message(feedback));
  }

  /** Stops the fork's work and archives it (the draft was sent or the popup was closed). */
  async close(forkId: string): Promise<void> {
    for (const open of this.forks.values()) open.delete(forkId);
    await this.sdk.stop(forkId).catch(() => undefined);
    await this.sdk.archive(forkId).catch(() => undefined);
  }

  /** The source thread was archived or deleted: its forks go too (bb archives lifecycle-owned forks; this also stops their runtime). */
  async closeFor(sourceThreadId: string): Promise<void> {
    const open = [...(this.forks.get(sourceThreadId) ?? [])];
    this.forks.delete(sourceThreadId);
    await Promise.all(open.map((id) => this.sdk.stop(id).catch(() => undefined)));
  }
}
