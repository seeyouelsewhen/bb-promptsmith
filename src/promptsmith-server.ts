// Promptsmith on the bb server: the rewrite runs in a seeded aside fork of the thread, the way bb's side chat does. The fork is a hidden bb thread
// (same conversation, same provider, same tools, any web search the user has), owned by the source thread so bb archives it with it. It is told to produce
// only the rewritten prompt; the popup shows it with bb's own ThreadChat, and Replace draft / Send / Revise read its latest answer from here.
import { checkRewrite, FORK_TITLE, isShortFollowUp, rewriteOf } from "./promptsmith-draft.js";
import type { Action, NextMessage, UsageLog } from "./usage-log.js";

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
  /** The thread already has a conversation. */
  hasContext(threadId: string): Promise<boolean>;
  /** Sequence number of the thread's latest event. */
  lastSeq(threadId: string): Promise<number>;
}

/** Builds the agent-only context and the first message of a rewrite from the directive files; throws a readable message when a file is missing or broken. */
export type ForkBuilder = (input: { draft: string; directives: string[] }) => {
  context: string;
  message: string;
  research: boolean;
};

export interface Rewrite {
  /** Null when the draft was short enough to go through as written. */
  forkId: string | null;
  /** A directive asked for research: the fork may search. */
  research: boolean;
  leftAsIs: boolean;
}

interface Meta {
  thread: string;
  draft: string;
  /** The over-the-cap rewrite was already sent back once for shortening. */
  shortened: boolean;
  loggedRewrite: string;
}

const WORKING = new Set(["active", "pending", "starting", "stopping"]);

export class Promptsmith {
  /** Open rewrite forks by source thread, so a source that goes away takes them with it. */
  private forks = new Map<string, Set<string>>();
  private meta = new Map<string, Meta>();

  constructor(
    private readonly sdk: ForkSdk,
    private readonly log: UsageLog,
    private readonly next: NextMessage,
  ) {}

  /** Starts a rewrite: forks the thread with the instructions as agent-only context and the draft as the first message. A short reply in a thread with a conversation, with no directive, is left as written unless `rewriteAnyway`. */
  async start(
    sourceThreadId: string,
    input: { draft: string; directives: string[]; rewriteAnyway?: boolean },
    build: ForkBuilder,
  ): Promise<Rewrite> {
    if (!input.rewriteAnyway && !input.directives.length && isShortFollowUp(input.draft)) {
      if (await this.sdk.hasContext(sourceThreadId)) {
        await this.log.write({ type: "left-as-is", thread: sourceThreadId, draft: input.draft });
        return { forkId: null, research: false, leftAsIs: true };
      }
    }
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
    this.meta.set(forkId, { thread: sourceThreadId, draft: input.draft, shortened: false, loggedRewrite: "" });
    await this.log.write({
      type: "start",
      fork: forkId,
      thread: sourceThreadId,
      draft: input.draft,
      directives: input.directives,
    });
    return { forkId, research: built.research, leftAsIs: false };
  }

  /** The fork's state and its latest answer: what Replace draft and Send use. An answer over the length cap is sent back once to be shortened. */
  async answer(forkId: string): Promise<ForkAnswer> {
    const status = await this.sdk.status(forkId);
    if (status === "error") return { status: "failed", text: await this.sdk.output(forkId).catch(() => "") };
    if (WORKING.has(status)) return { status: "working", text: "" };
    const text = await this.sdk.output(forkId);
    const meta = this.meta.get(forkId);
    const rewrite = rewriteOf(text);
    if (meta && "text" in rewrite) {
      const check = checkRewrite(meta.draft, rewrite.text);
      if (meta.loggedRewrite !== text) {
        meta.loggedRewrite = text;
        await this.log.write({
          type: "rewrite",
          fork: forkId,
          text,
          dropped: check.dropped,
          words: check.words,
          cap: check.cap,
        });
      }
      if (check.overCap && !meta.shortened) {
        meta.shortened = true;
        await this.sdk.send(
          forkId,
          `That rewrite has ${check.words} words and the limit is ${check.cap}. Shorten it to under ${check.cap} words, keep every constraint of the draft, and reply with only the new prompt.`,
        );
        return { status: "working", text: "" };
      }
    }
    return { status: "ready", text };
  }

  /** Asks the fork to revise its answer. A fork that is still working queues the feedback. */
  async revise(forkId: string, feedback: string, message: (feedback: string) => string): Promise<void> {
    const meta = this.meta.get(forkId);
    if (meta) meta.shortened = false;
    await this.log.write({ type: "revision", fork: forkId, feedback });
    await this.sdk.send(forkId, message(feedback));
  }

  /** The popup is done: logs what the user did, then stops and archives the fork if there is one. `text` is what went to the composer. */
  async finish(
    sourceThreadId: string,
    forkId: string | null,
    action: Action,
    text: string,
    draft: string,
  ): Promise<void> {
    const meta = forkId ? this.meta.get(forkId) : undefined;
    const shown = action === "dismiss" || action === "restart" ? (meta?.draft ?? draft) : text;
    await this.log.write({ type: "action", fork: forkId, thread: sourceThreadId, action, text: shown });
    if (action !== "restart")
      this.next.expect(sourceThreadId, {
        fork: forkId,
        action,
        shown,
        afterSeq: await this.sdk.lastSeq(sourceThreadId).catch(() => 0),
      });
    if (forkId) await this.close(forkId);
  }

  /** Stops the fork's work and archives it. */
  async close(forkId: string): Promise<void> {
    for (const open of this.forks.values()) open.delete(forkId);
    this.meta.delete(forkId);
    await this.sdk.stop(forkId).catch(() => undefined);
    await this.sdk.archive(forkId).catch(() => undefined);
  }

  /** The source thread was archived or deleted: its forks go too (bb archives lifecycle-owned forks; this also stops their runtime). */
  async closeFor(sourceThreadId: string): Promise<void> {
    const open = [...(this.forks.get(sourceThreadId) ?? [])];
    this.forks.delete(sourceThreadId);
    this.next.forget(sourceThreadId);
    await Promise.all(open.map((id) => this.sdk.stop(id).catch(() => undefined)));
  }
}
