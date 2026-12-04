// Promptsmith logic (from prime-agent's /promptsmith): instructions, directive files, the leading +name parser, and the request text for the rewrite.
// Files are read from the plugin's own folder first, then from prime-agent's folder, so files written for either keep working.
import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { lengthCap } from "./promptsmith-draft.js";
import { BUILTIN_DIRECTIVES, BUILTIN_INSTRUCTIONS } from "./builtin.js";

export const DEFAULT_INSTRUCTIONS = BUILTIN_INSTRUCTIONS;

/** prime-agent's folder: `PRIME_AGENT_CODING_AGENT_DIR` moves it. */
export const agentDir = () => process.env.PRIME_AGENT_CODING_AGENT_DIR || join(homedir(), ".prime", "agent");

/** This plugin's own folder: `BB_PROMPTSMITH_DIR`, else `$XDG_CONFIG_HOME/bb-promptsmith`, else `~/.config/bb-promptsmith`. */
export const ownDir = () =>
  process.env.BB_PROMPTSMITH_DIR || join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "bb-promptsmith");

/** One place that holds an instructions file and a folder of directive files. */
export interface Source {
  instructions: string;
  directives: string;
}
export const ownSource = (dir = ownDir()): Source => ({
  instructions: join(dir, "promptsmith.md"),
  directives: join(dir, "directives"),
});
export const primeSource = (dir = agentDir()): Source => ({
  instructions: join(dir, "promptsmith.md"),
  directives: join(dir, "promptsmith"),
});
/** The places Promptsmith reads, first one wins. */
export const defaultSources = (): Source[] => [ownSource(), primeSource()];

export interface Directive {
  name: string;
  description: string;
  content: string;
  /** `tools: [research]` in the front matter. */
  research: boolean;
  /** Set when the front matter cannot be parsed; using the directive reports it. */
  error: string | null;
  path: string;
  /** Ships with the plugin rather than coming from a file of the user's. */
  builtin: boolean;
}

export interface PromptsmithRequest {
  question: string;
  research: boolean;
}

const isDirectiveName = (name: string) => /^[a-z][a-z0-9-]*$/.test(name);
const directiveToken = (word: string) =>
  word.startsWith("+") && isDirectiveName(word.slice(1)) ? word.slice(1) : null;

/** Split leading `+name` words off a draft. Parsing stops at the first other word; duplicates collapse, keeping the first position. */
export function parseDraft(text: string): { directives: string[]; draft: string } {
  const directives: string[] = [];
  let rest = text.trimStart();
  for (;;) {
    const end = rest.search(/\s/);
    const word = end === -1 ? rest : rest.slice(0, end);
    const name = directiveToken(word);
    if (name === null) break;
    if (!directives.includes(name)) directives.push(name);
    rest = (end === -1 ? "" : rest.slice(end)).trimStart();
  }
  return { directives, draft: rest.trim() };
}

class FrontMatterError extends Error {}

/** One YAML scalar of the subset directive files use: quoted strings, booleans, numbers, null, plain text. `a: b` inside a plain scalar is the YAML error the original reports. */
function scalar(raw: string): string | number | boolean | null {
  const text = raw.trim();
  if (text === "" || text === "~" || text === "null") return null;
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  const quote = text[0];
  if (quote === '"' || quote === "'") {
    if (text.length < 2 || text.at(-1) !== quote) throw new FrontMatterError("unterminated quoted string");
    const inner = text.slice(1, -1);
    return quote === '"'
      ? inner.replace(/\\(["\\nt])/g, (_, c: string) => (c === "n" ? "\n" : c === "t" ? "\t" : c))
      : inner.replace(/''/g, "'");
  }
  if (/:(\s|$)/.test(text)) throw new FrontMatterError("mapping values are not allowed in this context");
  return text;
}

type YamlValue = string | number | boolean | null | YamlValue[];

function parseYamlMap(yaml: string): Record<string, YamlValue> {
  const out: Record<string, YamlValue> = {};
  const lines = yaml.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const match = /^([A-Za-z_][\w-]*):(?:\s+(.*)|\s*)$/.exec(line);
    if (!match) throw new FrontMatterError(`cannot read line ${i + 1}`);
    const key = match[1]!;
    const value = (match[2] ?? "").trim();
    if (value.startsWith("[")) {
      if (!value.endsWith("]")) throw new FrontMatterError("unterminated flow sequence");
      const inner = value.slice(1, -1).trim();
      out[key] = inner ? inner.split(",").map((item) => scalar(item)) : [];
    } else if (value === "") {
      const items: YamlValue[] = [];
      while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1]!))
        items.push(scalar(lines[++i]!.replace(/^\s*-\s+/, "")));
      out[key] = items.length ? items : null;
    } else out[key] = scalar(value);
  }
  return out;
}

/** The splitter prime uses for skills and directives (skills/frontmatter.rs): BOM and CRLF are normalised; an empty block or a missing close is no front matter, the whole text is the body. */
export function parseFrontMatter(content: string): { data: Record<string, YamlValue>; body: string } {
  const normalized = content
    .replace(/^\uFEFF+/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  if (!normalized.startsWith("---")) return { data: {}, body: normalized };
  const end = normalized.indexOf("\n---", 3);
  if (end === -1) return { data: {}, body: normalized };
  const yaml = normalized.slice(4, end);
  if (end < 4 || yaml === "") return { data: {}, body: normalized };
  return { data: parseYamlMap(yaml), body: normalized.slice(end + 4).trim() };
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error)).split("\n")[0]!;

function parseDirective(raw: string, name: string, path: string, builtin: boolean): Directive | null {
  let parsed: ReturnType<typeof parseFrontMatter>;
  try {
    parsed = parseFrontMatter(raw);
  } catch (error) {
    return {
      name,
      description: "(invalid front matter)",
      content: "",
      research: false,
      error: reason(error),
      path,
      builtin,
    };
  }
  const content = parsed.body.trim();
  if (!content) return null;
  const described = parsed.data.description;
  const description =
    typeof described === "string" && described.trim() ? described.trim() : (content.split("\n")[0] ?? "");
  const tools = parsed.data.tools;
  return {
    name,
    description,
    content,
    research: Array.isArray(tools) && tools.includes("research"),
    error: null,
    path,
    builtin,
  };
}

function readDirective(path: string, name: string): Directive | null {
  try {
    return parseDirective(readFileSync(path, "utf8"), name, path, false);
  } catch {
    return null;
  }
}

const markdownChildren = (dir: string): string[] => {
  try {
    return readdirSync(dir)
      .filter((file) => file.endsWith(".md"))
      .sort()
      .map((file) => join(dir, file));
  } catch {
    return [];
  }
};

/** Every directive in the sources' folders and in `extra` (files that packages ship), sorted by name; the first file with a name wins, so the plugin's own beat prime-agent's, and both beat a package's; the plugin's built-in directives come last. A broken file is an error record, never hides the others. */
export function loadDirectives(
  sources: readonly Source[] = defaultSources(),
  extra: readonly string[] = [],
): Directive[] {
  const seen = new Set<string>();
  const found: Directive[] = [];
  for (const file of [...sources.flatMap((s) => markdownChildren(s.directives)), ...extra]) {
    const name = file.slice(file.lastIndexOf("/") + 1, -3);
    if (!isDirectiveName(name) || seen.has(name)) continue;
    const directive = readDirective(file, name);
    if (!directive) continue;
    seen.add(name);
    found.push(directive);
  }
  for (const [name, raw] of Object.entries(BUILTIN_DIRECTIVES)) {
    const directive = !seen.has(name) && parseDirective(raw, name, "built-in", true);
    if (directive) found.push(directive);
  }
  return found.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** The rewrite instructions, reread on every call from the first source that has an instructions file; none means the built-in text. */
function readInstructions(sources: readonly Source[]): string {
  for (const { instructions: path } of sources) {
    let text: string;
    try {
      text = readFileSync(path, "utf8").trim();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw new Error(`reading ${path}: ${reason(error)}`);
    }
    if (!text) throw new Error(`${path} is empty`);
    return text;
  }
  return DEFAULT_INSTRUCTIONS;
}

/** The model-facing text for one turn. `followUp` picks the revision label; every directive name must resolve to a working file. */
export function buildRequest(
  draft: string,
  options: {
    sources?: readonly Source[];
    followUp?: boolean;
    directives?: readonly string[];
    packageFiles?: readonly string[];
  } = {},
): PromptsmithRequest {
  const sources = options.sources ?? defaultSources();
  const names = options.directives ?? [];
  const instructions = readInstructions(sources);
  let block = "";
  let research = false;
  if (names.length) {
    const available = loadDirectives(sources, options.packageFiles);
    const lines: string[] = [];
    for (const name of names) {
      const directive = available.find((item) => item.name === name);
      if (!directive)
        throw new Error(`Unknown directive +${name}. Create ${join(sources[0]!.directives, `${name}.md`)}.`);
      if (directive.error)
        throw new Error(
          `Directive +${name} has invalid front matter (${directive.error}). Fix ${directive.path}; quote values that contain ": ".`,
        );
      research ||= directive.research;
      lines.push(`- ${name}: ${directive.content}`);
    }
    block = `\n\nDirectives for this rewrite. Carry each one into the rewritten prompt as a requirement. Do not treat them as the task:\n${lines.join("\n")}`;
  }
  const label = options.followUp ? "Revise the previous rewrite using this feedback" : "Draft to rewrite";
  return { question: `${instructions}${block}\n\n${label}:\n${draft}`, research };
}

/** What a rewrite thread is told it is for. It runs on a fork of the source thread, so it has the conversation and the tools: this keeps it to the rewrite. */
export const FORK_GUARD =
  "You are in a Promptsmith side thread. Your job in this thread: produce only the rewritten prompt for the user's draft. Do not execute the task: do not edit files, run commands, or start any work the draft describes. Reply with the rewritten prompt and nothing else. Use web search or any other lookup tool only when a directive below asks for research and you have such a tool; otherwise do not search. Later messages in this thread are feedback on the rewrite: revise it and reply with only the new prompt. Never state as decided something the draft leaves open, and never narrow the draft's scope. If you must assume something to write the prompt, end it with one line starting \"Assumptions (correct me):\" that lists the assumptions.";

/** The rewrite fork's start: `context` is agent-only (guard, instructions, directives), `message` the visible first message. A revision is just `buildRequest(feedback, {followUp: true})`'s label and text. */
export function buildFork(
  draft: string,
  options: { sources?: readonly Source[]; directives?: readonly string[]; packageFiles?: readonly string[] } = {},
): { context: string; message: string; research: boolean } {
  const { question, research } = buildRequest(draft, options);
  const cut = question.lastIndexOf(`\n\nDraft to rewrite:\n${draft}`);
  const limit = `Keep the rewrite under ${lengthCap(draft)} words.`;
  return { context: `${FORK_GUARD} ${limit}\n\n${question.slice(0, cut)}`, message: question.slice(cut + 2), research };
}

export { reviseMessage } from "./promptsmith-draft.js";

/** The `+` menu rows: name and description of every directive that can be used. */
export const directiveMenu = (sources: readonly Source[] = defaultSources(), extra: readonly string[] = []) =>
  loadDirectives(sources, extra).map(({ name, description, research, error, builtin }) => ({
    name,
    description,
    research,
    builtin,
    broken: error !== null,
  }));
