# Promptsmith for bb

Rewrite the draft in your composer into a sharper prompt, with the thread's own model, before you send it.

![Promptsmith popup: a short draft and the rewrite below it](docs/screenshots/popup.png)

You type a quick, vague draft. Promptsmith turns it into a clear brief, in a side thread that never touches your real thread. You read the rewrite, ask for changes, then replace your draft or send it. It works with any bb agent. It is checked with Prime Agent and Codex.

## Install

1. In bb, open **Plugins**, search for **Promptsmith**, and click **Install**. Or run:

   ```sh
   bb plugin install --yes git:https://github.com/seeyouelsewhen/bb-promptsmith.git
   ```

2. Open any thread. The **+** menu in the composer now has **Promptsmith…**.

You need bb 0.51.0 or newer. Promptsmith adds no sign-in and no model of its own: it uses the agent of the thread you are in.

## Use it

1. Type a draft in the composer.
2. Open Promptsmith from the **+** menu, or press **Ctrl+Shift+P**. You can change the shortcut in bb's keyboard settings.
3. The rewrite streams into the popup. Then pick one:
   - **Replace draft** puts the rewrite in the composer so you can edit it.
   - **Send** replaces the draft and sends it. If the thread is busy, bb queues it.
   - **Revise** sends your note ("shorter", "keep my second point first") to the same side thread. It rewrites again.
4. Close the popup to stop and remove the side thread.

![The + menu in the composer with Promptsmith…](docs/screenshots/menu.png)

The side thread is a hidden fork of your thread. It sees the conversation and can use the thread's tools, so the rewrite fits your project. Your thread does not get a message, a turn or a cost from it. Archiving or deleting your thread also removes the side thread.

## Short replies and long rewrites

Promptsmith tries not to make your prompt worse.

- **Short follow-ups are left alone.** A draft of 25 words or fewer, with no `+directive`, in a thread that already has a conversation, is a reply, not a new task. The popup shows it unchanged with "Short follow-up: left as is". Click **Send** to send it, or **Rewrite anyway**. A `+directive` always rewrites.
- **Rewrites stay short.** The side thread is asked to keep the scope of your draft, to put anything it had to assume on a last line that starts `Assumptions (correct me):`, and to stay under four times your word count (never under 80 words). A rewrite over that limit is sent back once to be shortened. If it is still too long, **Replace draft** and **Send** stay off until you revise it.
- **Lost words get a warning.** If the rewrite drops a word that sets scope (only, never, without, except, at least, all) or a number from your draft, a warning shows above the buttons.

## Directives

A directive is a short instruction word that steers the rewrite. Start your draft with `+name`, or click **Directive** in the popup and pick from the list. You can use several.

![The directive list with built-in labels](docs/screenshots/directives.png)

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

### Your own directives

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

## Local log (off by default)

Turn on **Settings > Promptsmith > Keep a local log of rewrites** to see how rewrites work out for you. Each event adds one JSON line to `~/.config/bb-promptsmith/rewrites.jsonl`. `BB_PROMPTSMITH_DIR` and `XDG_CONFIG_HOME` move it. The folder is readable only by you, and nothing is sent anywhere.

It stores your draft and directives, each rewrite with its word count and check result, your revisions, what you did (replace, send, dismiss, left as is), and the next message you sent in that thread with a tag for how it relates to the rewrite. These texts can hold anything you wrote, so treat the file as private. Turn the setting off to stop, and delete the file to erase it.

## Works with

Promptsmith forks the thread with bb's own fork call, the same one bb's side chat uses. It has no code for a specific agent, so any bb agent that supports forks works.

- **Prime Agent** and **Codex**: checked.
- Claude Code, Pi and others: expected to work, not checked.

## Troubleshooting

- **Promptsmith… is greyed out.** The composer is empty. Type a draft first.
- **Nothing happens on Ctrl+Shift+P.** Click into the composer first. Another app or plugin may use the same shortcut: change it in bb's keyboard settings.
- **The popup says the rewrite failed.** The thread's agent returned an error. The popup shows it. Check that the thread's provider is signed in and works, then press **Revise** to try again.
- **My directive is missing.** Check the file name (`a-z`, `0-9`, `-`, starts with a letter) and the folder in the list above. A file with broken front matter shows as "broken" with the reason.
- **My edit to a directive does not show.** Reopen the popup. Files are read each time it opens.
- **Prime Agent users:** directives you wrote for Prime's `/promptsmith` command in `~/.prime/agent/promptsmith/` work as they are.

## Uninstall

```sh
bb plugin uninstall promptsmith
```

Your own directive files stay where they are. Delete `~/.config/bb-promptsmith/` if you want them gone.

## Develop

```sh
npm install
npm run check    # typecheck, lint, format, tests
bb plugin build . && bb plugin install --yes "$PWD"
```

## License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Not made or endorsed by the bb team.
