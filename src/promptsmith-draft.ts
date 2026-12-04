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
