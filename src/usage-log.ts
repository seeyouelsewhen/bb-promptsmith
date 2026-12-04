// The optional local log: what Promptsmith was given, what it wrote, what the user did with it and what they wrote next.
// Off unless the user turns it on. One JSON line per entry in a file only the user can read; nothing leaves the machine.
import { appendFileSync, chmodSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type Entry =
  | { type: "start"; fork: string; thread: string; draft: string; directives: string[] }
  | { type: "left-as-is"; thread: string; draft: string }
  | { type: "rewrite"; fork: string; text: string; dropped: string[]; words: number; cap: number }
  | { type: "revision"; fork: string; feedback: string }
  | { type: "action"; fork: string | null; thread: string; action: Action; text: string }
  | { type: "next-message"; fork: string | null; thread: string; text: string; outcome: Outcome };

/** What the user did with the rewrite: put it in the composer, sent it, closed the popup, or started another rewrite. */
export type Action = "replace" | "send" | "dismiss" | "restart" | "left-as-is" | "left-as-is-send";
export type Outcome = "kept" | "edited" | "rewrote-it" | "same-point" | "moved-on" | "sent-draft" | "other";

export class UsageLog {
  constructor(
    private readonly file: string,
    private readonly enabled: () => Promise<boolean>,
  ) {}

  async write(entry: Entry): Promise<void> {
    if (!(await this.enabled())) return;
    try {
      mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
      appendFileSync(this.file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o600 });
      chmodSync(this.file, 0o600);
    } catch {
      // a log that cannot be written must not break a rewrite
    }
  }
}

const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
const overlap = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.min(x.size, y.size);
};
const normal = (text: string) => text.trim().replace(/\s+/g, " ");

/** How the user's next message relates to what the popup gave them. */
export function outcomeOf(action: Action, shown: string, next: string): Outcome {
  if (action === "send" || action === "left-as-is-send") return overlap(shown, next) >= 0.6 ? "same-point" : "moved-on";
  if (action === "dismiss" || action === "restart") return overlap(shown, next) >= 0.6 ? "sent-draft" : "other";
  if (normal(shown) === normal(next)) return "kept";
  return overlap(shown, next) >= 0.6 ? "edited" : "rewrote-it";
}

interface Pending {
  fork: string | null;
  action: Action;
  /** The text the outcome is judged against: the rewrite, or the draft when the popup was dismissed. */
  shown: string;
  /** Last event of the thread when the user acted. */
  afterSeq: number;
}

/** After an action, waits for the thread's next message from the user and logs it with its outcome. */
export class NextMessage {
  private pending = new Map<string, Pending>();

  constructor(
    private readonly log: UsageLog,
    private readonly userMessages: (threadId: string, afterSeq: number) => Promise<{ seq: number; text: string }[]>,
  ) {}

  expect(thread: string, pending: Pending): void {
    this.pending.set(thread, pending);
  }

  /** Called when the thread has new events. A send's own message is skipped; the first other message is the next one. */
  async seen(thread: string): Promise<void> {
    const pending = this.pending.get(thread);
    if (!pending) return;
    const sentSelf = pending.action === "send" || pending.action === "left-as-is-send";
    const messages = await this.userMessages(thread, pending.afterSeq);
    const next = messages.find((m, i) => !(sentSelf && i === 0 && normal(m.text) === normal(pending.shown)));
    if (!next || this.pending.get(thread) !== pending) return;
    this.pending.delete(thread);
    await this.log.write({
      type: "next-message",
      fork: pending.fork,
      thread,
      text: next.text,
      outcome: outcomeOf(pending.action, pending.shown, next.text),
    });
  }

  forget(thread: string): void {
    this.pending.delete(thread);
  }
}
