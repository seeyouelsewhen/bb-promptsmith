Type a quick draft in the composer and let Promptsmith turn it into a clear prompt, written by the thread's own agent, before you send it.

## What you get

- **A rewrite in one step.** Press Ctrl+Shift+P or pick Promptsmith… in the + menu. The rewrite streams into a popup: Replace draft, Send, or Revise.
- **A rewrite that knows your project.** It runs in a hidden copy of your thread with the conversation and the thread's tools. Your thread gets no message and no turn from it.
- **No prompt bloat.** Short follow-ups are left as they are, rewrites keep your scope and stay short, and assumptions are listed on a last line for you to correct.
- **Directives.** Start a draft with `+sharpen`, `+adversarial`, `+ascii`, `+greenfield`, `+meta-research`, `+sota` or `+unattended`, or add your own as Markdown files.
- **An optional local log.** Off by default. When on, your drafts, rewrites and choices go to a file on your machine.

## How it works

Promptsmith forks the thread with bb's own fork call. The fork uses the thread's model, so each rewrite costs tokens like any turn of that agent. Closing the popup stops and removes the fork. The plugin has no model, key or sign-in of its own.

## Requirements

- bb 0.51.0 or newer.
- Any bb agent that supports forks. Checked with Prime Agent and Codex.
- Unofficial: not made or endorsed by the bb team.
