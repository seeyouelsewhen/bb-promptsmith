# Changelog

All notable changes to this plugin. Versions follow `version` in `package.json`.

## [0.1.0] - 2026-12-04

First release.

- Rewrite the composer draft in a hidden side thread, from the **+** menu or Ctrl+Shift+P.
- Replace draft, Send and Revise.
- Directives with a leading `+name`: seven built in (`+sharpen`, `+adversarial`, `+ascii`, `+greenfield`, `+meta-research`, `+sota`, `+unattended`).
- Your own directives and rewrite instructions in `~/.config/bb-promptsmith/` or `~/.prime/agent/promptsmith/`. A file with the same name overrides a built-in.
- Works with any bb agent that supports forks. Checked with Prime Agent and Codex.
