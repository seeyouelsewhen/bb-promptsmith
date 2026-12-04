# Changelog

All notable changes to this plugin. Versions follow `version` in `package.json`.

## [0.1.2] - 2026-12-04

- Docs: a shorter README. Usage, directives and troubleshooting moved to their own pages in `docs/`.
- Docs: corrected the cost note. The rewrite runs on the thread's model and costs tokens; your thread itself gets no message or turn.
- New screenshots of the current popup.

## [0.1.1] - 2026-12-04

- Short follow-ups (25 words or fewer, no `+directive`, in a thread with a conversation) are left as written. The popup offers **Send** or **Rewrite anyway**.
- Rewrites state assumptions on a last line, `Assumptions (correct me):`, and no longer state as decided what your draft leaves open.
- Rewrites have a length cap: four times your draft, never under 80 words. A longer rewrite is sent back once to be shortened, and Replace draft and Send stay off if it is still too long.
- A warning shows when a rewrite drops a scope word or a number from your draft.
- The built-in instructions keep the scope of your draft and look in the conversation and files before asking you a question.
- A new, opt-in local log of rewrites (Settings > Promptsmith). Off by default.

## [0.1.0] - 2026-12-04

First release.

- Rewrite the composer draft in a hidden side thread, from the **+** menu or Ctrl+Shift+P.
- Replace draft, Send and Revise.
- Directives with a leading `+name`: seven built in (`+sharpen`, `+adversarial`, `+ascii`, `+greenfield`, `+meta-research`, `+sota`, `+unattended`).
- Your own directives and rewrite instructions in `~/.config/bb-promptsmith/` or `~/.prime/agent/promptsmith/`. A file with the same name overrides a built-in.
- Works with any bb agent that supports forks. Checked with Prime Agent and Codex.
