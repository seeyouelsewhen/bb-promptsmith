import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildRequest, directiveMenu, loadDirectives, ownSource, primeSource } from "../src/promptsmith.js";
import { BUILTIN_INSTRUCTIONS } from "../src/builtin.js";

const tmp = () => mkdtempSync(join(tmpdir(), "builtin-"));
const NAMES = ["adversarial", "ascii", "greenfield", "meta-research", "sharpen", "sota", "unattended"];

describe("built-in baseline", () => {
  it("works with no user files at all", () => {
    const sources = [ownSource(tmp()), primeSource(tmp())];
    expect(loadDirectives(sources, []).map((d) => d.name)).toEqual(NAMES);
    expect(loadDirectives(sources, []).every((d) => d.builtin && d.error === null)).toBe(true);
    expect(directiveMenu(sources, []).find((d) => d.name === "meta-research")).toMatchObject({
      research: true,
      builtin: true,
    });
    const request = buildRequest("fix the feed", { sources, directives: ["sota", "meta-research"] });
    expect(request.question.startsWith(BUILTIN_INSTRUCTIONS)).toBe(true);
    expect(request.question).toContain("- sota: Make the rewritten prompt require the main agent");
    expect(request.research).toBe(true);
  });

  it("meta-research tells the researcher to ignore advice written for older models", () => {
    const found = loadDirectives([ownSource(tmp())], []).find((d) => d.name === "meta-research");
    expect(found!.content).toContain("Ignore advice written for older models");
    expect(found!.research).toBe(true);
  });

  it("a user file with the same name wins, in either folder, and the rest stay built in", () => {
    const own = tmp();
    const prime = tmp();
    mkdirSync(join(own, "directives"), { recursive: true });
    writeFileSync(join(own, "directives", "sota.md"), "Own sota.");
    mkdirSync(join(prime, "promptsmith"), { recursive: true });
    writeFileSync(join(prime, "promptsmith", "ascii.md"), "Prime ascii.");
    const byName = Object.fromEntries(loadDirectives([ownSource(own), primeSource(prime)], []).map((d) => [d.name, d]));
    expect(byName.sota).toMatchObject({ content: "Own sota.", builtin: false });
    expect(byName.ascii).toMatchObject({ content: "Prime ascii.", builtin: false });
    expect(byName.sharpen!.builtin).toBe(true);
    expect(Object.keys(byName)).toHaveLength(NAMES.length);
  });

  it("a package's directive beats a built-in one", () => {
    const pkg = join(tmp(), "greenfield.md");
    writeFileSync(pkg, "Package greenfield.");
    const found = loadDirectives([ownSource(tmp())], [pkg]).find((d) => d.name === "greenfield");
    expect(found).toMatchObject({ content: "Package greenfield.", builtin: false });
  });

  it("a user instructions file replaces the built-in instructions", () => {
    const own = tmp();
    writeFileSync(join(own, "promptsmith.md"), "Own rules.");
    expect(buildRequest("d", { sources: [ownSource(own)] }).question).toBe("Own rules.\n\nDraft to rewrite:\nd");
  });
});
