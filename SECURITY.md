# Security

## Report a vulnerability

Report it privately through GitHub: the **Security** tab, then **Report a vulnerability**. Do not open a public
issue. Include the plugin and bb versions and the steps to reproduce. Leave out real keys and tokens.

## What the plugin can reach

- **Your draft and thread.** To rewrite, the plugin sends your draft and the fork's instructions to the thread's own
  agent, in a hidden fork of that thread. That agent and provider see it, as they see any message in the thread.
- **Your directive files.** It reads `~/.config/bb-promptsmith/` and `~/.prime/agent/promptsmith/` (and the
  Prime Agent packages listed in Prime's `settings.json`) on the machine that runs the bb server. It writes no files, unless you turn on the local log (see below).
- **No network of its own.** The plugin makes no network calls. Anything the side thread does with tools, such as
  research for `+meta-research`, is done by the thread's agent under that agent's own permissions.
- **The local log, if you turn it on.** Drafts, rewrites, revisions and your next message in the thread are written to `~/.config/bb-promptsmith/rewrites.jsonl`, readable only by you. Nothing leaves the machine.
- bb plugins run with full trust on your machine.
