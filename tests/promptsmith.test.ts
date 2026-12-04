import { vi } from "vitest";

vi.mock("../src/builtin.js", async (original) => ({
  ...(await original<typeof import("../src/builtin.js")>()),
  BUILTIN_DIRECTIVES: {},
}));
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildRequest,
  DEFAULT_INSTRUCTIONS,
  directiveMenu,
  loadDirectives,
  parseDraft,
  parseFrontMatter,
  ownSource,
  primeSource,
  FORK_GUARD,
  buildFork,
} from "../src/promptsmith.js";

const src = (dir: string) => [primeSource(dir)];
const agent = () => mkdtempSync(join(tmpdir(), "promptsmith-"));
const directive = (dir: string, name: string, text: string) => {
  mkdirSync(join(dir, "promptsmith"), { recursive: true });
  writeFileSync(join(dir, "promptsmith", `${name}.md`), text);
};
const HEAD =
  "Directives for this rewrite. Carry each one into the rewritten prompt as a requirement. Do not treat them as the task:";

describe("parseDraft", () => {
  it("splits leading +words and keeps later + words", () => {
    expect(parseDraft("+sota  +terse fix +1 bug")).toEqual({ directives: ["sota", "terse"], draft: "fix +1 bug" });
    expect(parseDraft("+1 on this")).toEqual({ directives: [], draft: "+1 on this" });
    expect(parseDraft("+sota")).toEqual({ directives: ["sota"], draft: "" });
    expect(parseDraft("+sota +sota  x")).toEqual({ directives: ["sota"], draft: "x" });
  });
});

describe("buildRequest", () => {
  it("reads the editable instructions on every call", () => {
    const dir = agent();
    expect(buildRequest("draft", { sources: src(dir) }).question).toContain("Do not execute the task");
    writeFileSync(join(dir, "promptsmith.md"), "Preserve numbered constraints.");
    expect(buildRequest("draft", { sources: src(dir) }).question).toBe(
      "Preserve numbered constraints.\n\nDraft to rewrite:\ndraft",
    );
    writeFileSync(join(dir, "promptsmith.md"), "Keep paths intact.");
    expect(buildRequest("shorter", { sources: src(dir), followUp: true }).question).toBe(
      "Keep paths intact.\n\nRevise the previous rewrite using this feedback:\nshorter",
    );
  });
  it("treats an empty instructions file as an error", () => {
    const dir = agent();
    writeFileSync(join(dir, "promptsmith.md"), "  \n");
    expect(() => buildRequest("draft", { sources: src(dir) })).toThrow("promptsmith.md is empty");
  });
  it("carries directives and rejects unknown and broken ones", () => {
    const dir = agent();
    directive(dir, "sota", "---\ndescription: SOTA answer\n---\nFind the SOTA answer.");
    directive(dir, "terse", "Keep it short.");
    expect(buildRequest("draft", { sources: src(dir), directives: ["sota", "terse"] }).question).toBe(
      `${DEFAULT_INSTRUCTIONS}\n\n${HEAD}\n- sota: Find the SOTA answer.\n- terse: Keep it short.\n\nDraft to rewrite:\ndraft`,
    );
    expect(() => buildRequest("draft", { sources: src(dir), directives: ["nope"] })).toThrow(
      /^Unknown directive \+nope\. Create .*nope\.md\.$/,
    );
    directive(dir, "broken", "---\ndescription: a: b\n---\nx");
    expect(() => buildRequest("draft", { sources: src(dir), directives: ["broken"] })).toThrow(
      /^Directive \+broken has invalid front matter \(.*\)\. Fix .*broken\.md;/,
    );
  });
  it("flags research only for a research directive", () => {
    const dir = agent();
    directive(dir, "meta", "---\ntools: [research]\n---\nFind the settled practice.");
    directive(dir, "terse", "Keep it short.");
    expect(buildRequest("draft", { sources: src(dir), directives: ["meta"] }).research).toBe(true);
    expect(buildRequest("draft", { sources: src(dir), directives: ["terse"] }).research).toBe(false);
    expect(buildRequest("draft", { sources: src(dir) }).research).toBe(false);
  });
});

describe("buildFork", () => {
  it("splits the request into the agent-only context and the visible draft message", () => {
    const dir = agent();
    directive(dir, "sota", "---\ndescription: SOTA answer\n---\nFind the SOTA answer.");
    const fork = buildFork("fix the feed\n\nDraft to rewrite:\nnot a label", {
      sources: src(dir),
      directives: ["sota"],
    });
    expect(fork.context).toBe(
      `${FORK_GUARD} Keep the rewrite under 80 words.\n\n${DEFAULT_INSTRUCTIONS}\n\n${HEAD}\n- sota: Find the SOTA answer.`,
    );
    expect(fork.message).toBe("Draft to rewrite:\nfix the feed\n\nDraft to rewrite:\nnot a label");
    expect(fork.research).toBe(false);
  });
  it("carries the research flag and the original's errors", () => {
    const dir = agent();
    directive(dir, "meta", "---\ntools: [research]\n---\nx");
    expect(buildFork("d", { sources: src(dir), directives: ["meta"] }).research).toBe(true);
    expect(() => buildFork("d", { sources: src(dir), directives: ["nope"] })).toThrow("Unknown directive +nope.");
  });
});

describe("loadDirectives", () => {
  it("sorts by name, rejects bad names, and describes by front matter or first line", () => {
    const dir = agent();
    directive(dir, "terse", "Keep it short.");
    directive(dir, "sota", "---\ndescription: SOTA answer\n---\nFind the SOTA answer.");
    directive(dir, "Bad Name", "ignored");
    directive(dir, "empty", "---\ndescription: nothing\n---\n");
    expect(loadDirectives(src(dir)).map((d) => [d.name, d.description])).toEqual([
      ["sota", "SOTA answer"],
      ["terse", "Keep it short."],
    ]);
    expect(directiveMenu(src(dir))[0]).toMatchObject({ name: "sota", research: false, broken: false });
  });
  it("lists a broken directive without hiding the others", () => {
    const dir = agent();
    directive(dir, "ascii", "---\ndescription: a: b\n---\nx");
    directive(dir, "fine", "Fine.");
    expect(loadDirectives(src(dir)).map((d) => [d.name, d.error !== null])).toEqual([
      ["ascii", true],
      ["fine", false],
    ]);
  });
  it("a missing directory is empty", () => {
    expect(loadDirectives(src(join(agent(), "nope")))).toEqual([]);
  });
  it("keeps the old splitter's result for edge cases", () => {
    const dir = agent();
    const cases: [string, string][] = [
      ["bom", "\uFEFF---\ndescription: Bom\n---\nBody text."],
      ["crlf", "---\r\ndescription: Crlf\r\n---\r\nBody text."],
      ["empty-block", "---\n---\nBody text."],
      ["no-close", "---\ndescription: x\nBody text."],
    ];
    for (const [name, text] of cases) directive(dir, name, text);
    expect(loadDirectives(src(dir)).map((d) => [d.name, d.description, d.content])).toEqual([
      ["bom", "Bom", "Body text."],
      ["crlf", "Crlf", "Body text."],
      ["empty-block", "---", "---\n---\nBody text."],
      ["no-close", "---", "---\ndescription: x\nBody text."],
    ]);
  });
  it("reads tools as a flow or block list, and quoted descriptions", () => {
    const dir = agent();
    directive(dir, "flow", '---\ndescription: "Has: a colon"\ntools: [research, other]\n---\nx');
    directive(dir, "block", "---\ntools:\n  - research\n---\ny");
    directive(dir, "none", "---\ntools: []\n---\nz");
    const byName = Object.fromEntries(loadDirectives(src(dir)).map((d) => [d.name, d]));
    expect(byName.flow).toMatchObject({ research: true, description: "Has: a colon" });
    expect(byName.block!.research).toBe(true);
    expect(byName.none!.research).toBe(false);
  });
});

describe("parseFrontMatter", () => {
  it("parses the skill-style header and body", () => {
    expect(parseFrontMatter("---\nname: my-skill\ndescription: A skill\n---\nUse it well.")).toEqual({
      data: { name: "my-skill", description: "A skill" },
      body: "Use it well.",
    });
    expect(parseFrontMatter("Just text")).toEqual({ data: {}, body: "Just text" });
  });
});

describe("own folder and prime-agent folder", () => {
  it("reads directives and instructions from both, the plugin's own first", () => {
    const own = agent();
    const prime = agent();
    const sources = [ownSource(own), primeSource(prime)];
    mkdirSync(join(own, "directives"), { recursive: true });
    writeFileSync(join(own, "directives", "sota.md"), "---\ndescription: Own\n---\nOwn text.");
    directive(prime, "sota", "Prime text.");
    directive(prime, "ascii", "Draw it.");
    expect(loadDirectives(sources).map((d) => [d.name, d.content])).toEqual([
      ["ascii", "Draw it."],
      ["sota", "Own text."],
    ]);
    expect(buildRequest("d", { sources }).question).toBe(`${DEFAULT_INSTRUCTIONS}\n\nDraft to rewrite:\nd`);
    writeFileSync(join(prime, "promptsmith.md"), "Prime rules.");
    expect(buildRequest("d", { sources }).question).toContain("Prime rules.");
    writeFileSync(join(own, "promptsmith.md"), "Own rules.");
    expect(buildRequest("d", { sources }).question).toContain("Own rules.");
  });
  it("names the directive folder to create in the plugin's own folder", () => {
    const own = agent();
    expect(() => buildRequest("d", { sources: [ownSource(own), primeSource(agent())], directives: ["x"] })).toThrow(
      join(own, "directives", "x.md"),
    );
  });
  it("an empty instructions file is an error that names the file", () => {
    const own = agent();
    writeFileSync(join(own, "promptsmith.md"), " ");
    expect(() => buildRequest("d", { sources: [ownSource(own)] })).toThrow(join(own, "promptsmith.md"));
  });
});
