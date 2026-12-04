# Directives

A directive is a short instruction word that steers the rewrite. Start your draft with `+name`, or click **Directive** in the popup and pick from the list. You can use several.

![The directive list with built-in labels](screenshots/directives.png)

Seven directives are built in and work with no setup:

| Directive        | What the rewrite asks the main agent to do                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `+sharpen`       | Turn a vague or bundled goal into a clear brief: goal, parts, deliverable, assumptions.                                |
| `+adversarial`   | Check its own earlier work for overcomplication, oversimplification, overstatement, false flags and missed edge cases. |
| `+ascii`         | Explain with ASCII diagrams, one per idea, side by side for comparisons.                                               |
| `+greenfield`    | Say what the ideal rebuild would be if the codebase did not exist, and whether the current shape is defensible.        |
| `+meta-research` | Research how practitioners prompt this kind of task first (the side thread may look things up).                        |
| `+sota`          | Find the best current answer for this exact system: first principles, 80/20.                                           |
| `+unattended`    | Finish end to end without asking you, and record every decision.                                                       |

## Your own directives

Add a file `<name>.md` to a folder. The name uses lowercase letters, digits and dashes and starts with a letter. The file body is the instruction. Optional front matter:

```md
---
description: "Shown in the directive list"
tools: [research]
---

Make the rewritten prompt ask the main agent to ...
```

`tools: [research]` lets the side thread look things up with the tools your provider gives it.

Promptsmith reads these places, in this order. The first file with a given name wins, so you can override a built-in:

| Folder                      | Directives              | Rewrite instructions     |
| --------------------------- | ----------------------- | ------------------------ |
| `~/.config/bb-promptsmith/` | `directives/<name>.md`  | `promptsmith.md`         |
| `~/.prime/agent/`           | `promptsmith/<name>.md` | `promptsmith.md`         |
| Built in                    | the seven above         | the default instructions |

To change how every rewrite is written, put your own `promptsmith.md` in one of the folders. An empty file is an error. Files are read on the machine that runs the bb server, each time you open the popup.

Set `BB_PROMPTSMITH_DIR` to move the first folder. `XDG_CONFIG_HOME` is respected. `PRIME_AGENT_CODING_AGENT_DIR` moves the second.
