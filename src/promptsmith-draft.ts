// What the popup does with the draft's leading +directive words: read them, and add or drop one without touching the rest of the text.
// Pure and browser-safe (promptsmith.ts reads files, so the app cannot import it).

const NAME = /^[a-z][a-z0-9-]*$/;

/** The leading `+name` words and the draft after them. Same rule as parseDraft in promptsmith.ts: stops at the first other word, duplicates collapse. */
export function leadingDirectives(text: string): { directives: string[]; draft: string } {
  const directives: string[] = [];
  let rest = text.trimStart();
  for (;;) {
    const end = rest.search(/\s/);
    const word = end === -1 ? rest : rest.slice(0, end);
    if (!word.startsWith("+") || !NAME.test(word.slice(1))) break;
    if (!directives.includes(word.slice(1))) directives.push(word.slice(1));
    rest = (end === -1 ? "" : rest.slice(end)).trimStart();
  }
  return { directives, draft: rest.trim() };
}

/** The same draft with `name` added to, or removed from, its leading directives. */
export function toggleDirective(text: string, name: string): string {
  const { directives, draft } = leadingDirectives(text);
  const next = directives.includes(name) ? directives.filter((d) => d !== name) : [...directives, name];
  return [...next.map((d) => `+${d}`), draft].filter(Boolean).join(" ");
}

/** The message that asks a rewrite thread to revise its last answer; the label is the original's. */
export const reviseMessage = (feedback: string) => `Revise the previous rewrite using this feedback:\n${feedback}`;

/** The text Replace and Send use: the first fenced markdown block when there is one, else the trimmed answer. Empty text and text starting with `!` (it would run as a shell command) are refused. */
export function rewriteOf(answer: string): { text: string } | { refusal: string } {
  const fence = /```markdown[^\n]*\n([\s\S]*?)```/.exec(answer);
  const text = (fence ? fence[1]! : answer).trim();
  if (!text) return { refusal: "The rewrite is empty." };
  if (text.startsWith("!"))
    return { refusal: "The rewrite starts with !, so it would run as a shell command. Edit it first." };
  return { text };
}

/** The title of a rewrite fork. The daemon session carries it ("[bb] <title>", with " (<id>)" added on a name collision), which is how the sessions page tells a fork from a session. */
export const FORK_TITLE = "Promptsmith rewrite";
export const isRewriteFork = (sessionName: string | null | undefined) =>
  new RegExp(`^(\\[bb\\] )?${FORK_TITLE}( \\([0-9a-f]{8}\\))?$`).test(sessionName ?? "");

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** A draft this short, in a thread that already has a conversation, is a reply rather than a new task: it goes through as written. */
export const SHORT_FOLLOW_UP_WORDS = 25;
export const isShortFollowUp = (draft: string) => wordCount(draft) <= SHORT_FOLLOW_UP_WORDS;

/** The most words a rewrite may have for a draft: four times the draft, never under 80. The rewrite is asked to stay inside it and held to it. */
export const lengthCap = (draft: string) => Math.max(80, wordCount(draft) * 4);

/** Words of a draft that set its scope. A group is kept when the rewrite has any word of the group, so "never" may become "do not". */
const SCOPE_GROUPS: { label: string; draft: RegExp; rewrite: RegExp }[] = [
  {
    label: "a limit (only, just)",
    draft: /\b(only|just|solely|exclusively|merely)\b/i,
    rewrite: /\b(only|just|solely|exclusively|merely|limit|limited|restrict\w*)\b/i,
  },
  {
    label: "a ban (not, never, without)",
    draft: /\b(not|never|no|without|don't|dont|doesn't|won't|can't|cannot|avoid)\b/i,
    rewrite: /\b(not|never|no|without|don't|do not|doesn't|won't|can't|cannot|avoid|must not|nothing)\b/i,
  },
  {
    label: "an exception (except, unless)",
    draft: /\b(except|unless|excluding|other than|besides)\b/i,
    rewrite: /\b(except|unless|excluding|other than|besides|apart from|but not)\b/i,
  },
  {
    label: "an amount (at least, at most, up to)",
    draft: /\b(at least|at most|no more than|no less than|up to|minimum|maximum|max|min)\b/i,
    rewrite: /\b(at least|at most|no more than|no less than|up to|minimum|maximum|max|min|fewer than|more than)\b/i,
  },
  {
    label: "everything (all, every, each)",
    draft: /\b(all|every|each|any)\b/i,
    rewrite: /\b(all|every|each|any|whole|entire|everything)\b/i,
  },
];

export interface RewriteCheck {
  /** Things the draft says that the rewrite may have lost. */
  dropped: string[];
  words: number;
  cap: number;
  overCap: boolean;
}

/** The code check on a rewrite: it keeps the draft's scope words and numbers, and stays inside the length cap. */
export function checkRewrite(draft: string, rewrite: string): RewriteCheck {
  const dropped: string[] = [];
  for (const group of SCOPE_GROUPS)
    if (group.draft.test(draft) && !group.rewrite.test(rewrite)) dropped.push(group.label);
  const numbers = new Set(draft.match(/\d+(?:[.,]\d+)?/g) ?? []);
  const kept = new Set(rewrite.match(/\d+(?:[.,]\d+)?/g) ?? []);
  for (const n of numbers) if (!kept.has(n)) dropped.push(`the number ${n}`);
  const words = wordCount(rewrite);
  const cap = lengthCap(draft);
  return { dropped, words, cap, overCap: words > cap };
}
