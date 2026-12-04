// Directive files shipped by prime packages (settings.json `packages`), as the original /promptsmith read them: each package's `package.json` `pi.promptsmith`
// entries (a .md file, or a directory of them), else a `promptsmith/` directory at the package root. Only sources whose install path is fixed are read:
// local paths and git checkouts. An npm source is skipped, and so is a package that is not installed; neither is an error.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

type Scope = "user" | "project";

/** `github.com/user/repo`: host and path of a git source string, else null (prime's parse_source: `git:`, https/ssh URLs, `git@host:path`). */
export function gitSource(source: string): { host: string; path: string } | null {
  const text = source.replace(/^git:(?!\/\/)/, "").replace(/@[^@/:]+$/, "");
  const url = /^(?:https?|ssh|git\+https?|git\+ssh):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+?)(?:\.git)?\/?$/.exec(text);
  if (url) return { host: url[1]!, path: url[2]! };
  const scp = /^[^@/]+@([^:/]+):(.+?)(?:\.git)?$/.exec(text);
  if (scp) return { host: scp[1]!, path: scp[2]! };
  const bare = /^([^/\s]+\.[^/\s]+|localhost)\/(.+?)(?:\.git)?$/.exec(text);
  return source.startsWith("git:") && bare ? { host: bare[1]!, path: bare[2]! } : null;
}

const sourceOf = (entry: unknown): string | null =>
  typeof entry === "string"
    ? entry
    : entry && typeof entry === "object" && typeof (entry as { source?: unknown }).source === "string"
      ? (entry as { source: string }).source
      : null;

/** Where a package source is installed, or null when it is not read here (npm) or not there. */
export function installedPath(source: string, scope: Scope, agentDir: string, cwd: string): string | null {
  if (source.startsWith("npm:")) return null;
  const base = scope === "user" ? agentDir : join(cwd, ".prime", "agent");
  const git = gitSource(source);
  const path = git
    ? join(base, "git", git.host, git.path)
    : resolve(
        base,
        source === "~"
          ? homedir()
          : source.startsWith("~/")
            ? join(homedir(), source.slice(2))
            : isAbsolute(source)
              ? source
              : source,
      );
  return existsSync(path) ? path : null;
}

const markdownIn = (path: string): string[] => {
  try {
    if (statSync(path).isDirectory())
      return readdirSync(path)
        .filter((file) => file.endsWith(".md"))
        .sort()
        .map((file) => join(path, file));
    return path.endsWith(".md") ? [path] : [];
  } catch {
    return [];
  }
};

/** One package's directive files: its manifest's `pi.promptsmith` entries, else `promptsmith/`. */
export function packageDirectives(root: string): string[] {
  try {
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { pi?: { promptsmith?: unknown } };
    const entries = manifest.pi?.promptsmith;
    if (Array.isArray(entries))
      return entries.filter((e): e is string => typeof e === "string").flatMap((e) => markdownIn(resolve(root, e)));
  } catch {
    // no manifest, or not JSON: the directory form applies
  }
  return markdownIn(join(root, "promptsmith"));
}

const packagesOf = (settingsFile: string): unknown[] => {
  try {
    const packages = (JSON.parse(readFileSync(settingsFile, "utf8")) as { packages?: unknown }).packages;
    return Array.isArray(packages) ? packages : [];
  } catch {
    return [];
  }
};

/** The directive files of every configured package: the project's packages first, then the user's, each in settings order. */
export function packageDirectiveFiles(agentDir: string, cwd: string | null): string[] {
  const scopes: [Scope, string][] = [
    ...(cwd ? [["project", join(cwd, ".prime", "agent", "settings.json")] as [Scope, string]] : []),
    ["user", join(agentDir, "settings.json")],
  ];
  return scopes.flatMap(([scope, file]) =>
    packagesOf(file).flatMap((entry) => {
      const source = sourceOf(entry);
      const root = source && installedPath(source, scope, agentDir, cwd ?? agentDir);
      return root ? packageDirectives(root) : [];
    }),
  );
}
