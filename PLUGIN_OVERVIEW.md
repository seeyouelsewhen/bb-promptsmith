Write a quick draft in the composer, and let Promptsmith turn it into a sharper prompt before you send it.

## What you get

- **A rewrite in one click.** Open Promptsmith from the + menu or with Ctrl+Shift+P. The rewrite streams into a popup.
- **Your thread stays clean.** The rewrite runs in a hidden side thread that forks yours. It adds no message, no turn and no cost to your thread.
- **Replace, Send or Revise.** Put the rewrite in the composer, send it right away, or give feedback and get a new version.
- **Directives.** Start a draft with `+sharpen`, `+adversarial`, `+ascii`, `+greenfield`, `+meta-research`, `+sota` or `+unattended` to steer the rewrite. All seven are built in.
- **Your own directives.** Drop a `<name>.md` file in `~/.config/bb-promptsmith/directives/` to add one, or to replace a built-in. Directives written for Prime Agent's `/promptsmith` work too.
- **Your own rewrite instructions.** Put a `promptsmith.md` in `~/.config/bb-promptsmith/` to change how every rewrite is written.

## How it works

Promptsmith forks the current thread with bb's own side-thread call. The fork uses the thread's model, conversation and tools, so the rewrite fits your project. Closing the popup stops and removes the fork. The plugin has no model, key or sign-in of its own.

## Requirements

- bb 0.51.0 or newer.
- Any bb agent that supports forks. Checked with Prime Agent and Codex.
- Unofficial: not made or endorsed by the bb team.
