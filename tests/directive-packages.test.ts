import { vi } from "vitest";

vi.mock("../src/builtin.js", async (original) => ({
  ...(await original<typeof import("../src/builtin.js")>()),
  BUILTIN_DIRECTIVES: {},
}));
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gitSource, installedPath, packageDirectiveFiles, packageDirectives } from "../src/directive-packages.js";
import { buildRequest, loadDirectives, primeSource } from "../src/promptsmith.js";

const tmp = () => mkdtempSync(join(tmpdir(), "pkg-"));
const write = (path: string, text: string) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};

describe("gitSource", () => {
  it("reads prime's git source forms", () => {
    expect(gitSource("git:github.com/user/repo")).toEqual({ host: "github.com", path: "user/repo" });
    expect(gitSource("git:github.com/user/repo@v1")).toEqual({ host: "github.com", path: "user/repo" });
    expect(gitSource("https://github.com/user/repo.git")).toEqual({ host: "github.com", path: "user/repo" });
    expect(gitSource("git@github.com:user/repo.git")).toEqual({ host: "github.com", path: "user/repo" });
    expect(gitSource("ssh://git@git.example.net:2222/Team/pi-config.git")).toEqual({
      host: "git.example.net",
      path: "Team/pi-config",
    });
  });
  it("leaves local paths and npm specs alone", () => {
    expect(gitSource("/abs/path")).toBeNull();
    expect(gitSource("./rel")).toBeNull();
    expect(gitSource("npm:@scope/pkg@1.0.0")).toBeNull();
    expect(gitSource("git://host/path")).toBeNull();
  });
});

describe("installedPath", () => {
  it("finds local and git installs per scope, and skips npm and missing packages", () => {
    const agent = tmp();
    const cwd = tmp();
    mkdirSync(join(agent, "git", "github.com", "u", "r"), { recursive: true });
    mkdirSync(join(cwd, ".prime", "agent", "git", "github.com", "p", "q"), { recursive: true });
    mkdirSync(join(agent, "local-pkg"), { recursive: true });
    expect(installedPath("git:github.com/u/r", "user", agent, cwd)).toBe(join(agent, "git", "github.com", "u", "r"));
    expect(installedPath("git:github.com/p/q", "project", agent, cwd)).toBe(
      join(cwd, ".prime", "agent", "git", "github.com", "p", "q"),
    );
    expect(installedPath("local-pkg", "user", agent, cwd)).toBe(join(agent, "local-pkg"));
    expect(installedPath(join(agent, "local-pkg"), "project", agent, cwd)).toBe(join(agent, "local-pkg"));
    expect(installedPath("npm:pkg@1.0.0", "user", agent, cwd)).toBeNull();
    expect(installedPath("git:github.com/not/installed", "user", agent, cwd)).toBeNull();
  });
});

describe("packageDirectives", () => {
  it("reads pi.promptsmith entries (a file or a directory), else a promptsmith directory", () => {
    const manifest = tmp();
    write(
      join(manifest, "package.json"),
      JSON.stringify({ pi: { promptsmith: ["directives", "single.md", "missing"] } }),
    );
    write(join(manifest, "directives", "sota.md"), "x");
    write(join(manifest, "directives", "notes.txt"), "no");
    write(join(manifest, "single.md"), "y");
    write(join(manifest, "promptsmith", "ignored.md"), "z");
    expect(packageDirectives(manifest)).toEqual([join(manifest, "directives", "sota.md"), join(manifest, "single.md")]);
    const plain = tmp();
    write(join(plain, "promptsmith", "ascii.md"), "a");
    write(join(plain, "promptsmith", "adversarial.md"), "b");
    expect(packageDirectives(plain)).toEqual([
      join(plain, "promptsmith", "adversarial.md"),
      join(plain, "promptsmith", "ascii.md"),
    ]);
    write(join(plain, "package.json"), "not json");
    expect(packageDirectives(plain)).toHaveLength(2);
  });
});

describe("packageDirectiveFiles", () => {
  it("lists the project's packages before the user's, string or object entries, skipping what is not installed", () => {
    const agent = tmp();
    const cwd = tmp();
    write(join(agent, "team", "promptsmith", "sota.md"), "team");
    write(join(cwd, "proj", "promptsmith", "local.md"), "proj");
    write(
      join(agent, "settings.json"),
      JSON.stringify({ packages: [{ source: join(agent, "team") }, "npm:other@1.0.0", "git:github.com/none/here"] }),
    );
    write(join(cwd, ".prime", "agent", "settings.json"), JSON.stringify({ packages: [join(cwd, "proj")] }));
    expect(packageDirectiveFiles(agent, cwd)).toEqual([
      join(cwd, "proj", "promptsmith", "local.md"),
      join(agent, "team", "promptsmith", "sota.md"),
    ]);
    expect(packageDirectiveFiles(agent, null)).toEqual([join(agent, "team", "promptsmith", "sota.md")]);
    expect(packageDirectiveFiles(tmp(), null)).toEqual([]);
  });
});

describe("package directives in a request", () => {
  it("are offered after the user's own, which win a name clash, and a research one flags research", () => {
    const agent = tmp();
    const pkg = tmp();
    write(join(agent, "promptsmith", "sota.md"), "Mine.");
    write(join(pkg, "promptsmith", "sota.md"), "Team.");
    write(join(pkg, "promptsmith", "ascii.md"), "---\ntools: [research]\n---\nDraw it.");
    const files = packageDirectives(pkg);
    expect(loadDirectives([primeSource(agent)], files).map((d) => [d.name, d.content])).toEqual([
      ["ascii", "Draw it."],
      ["sota", "Mine."],
    ]);
    const request = buildRequest("d", {
      sources: [primeSource(agent)],
      directives: ["ascii", "sota"],
      packageFiles: files,
    });
    expect(request.research).toBe(true);
    expect(request.question).toContain("- ascii: Draw it.\n- sota: Mine.");
  });
});
