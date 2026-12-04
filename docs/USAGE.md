# Using Promptsmith

## Rewrite a draft

1. Type a draft in the composer.
2. Open Promptsmith from the **+** menu, or press **Ctrl+Shift+P**. You can change the shortcut in bb's keyboard settings.
3. The rewrite streams into the popup. Then pick one:
   - **Replace draft** puts the rewrite in the composer so you can edit it.
   - **Send** replaces the draft and sends it. If the thread is busy, bb queues it.
   - **Revise** sends your note ("shorter", "keep my second point first") to the same side thread. It rewrites again.
4. Close the popup to stop and remove the side thread.

![The + menu in the composer with Promptsmith…](screenshots/menu.png)

## The side thread and its cost

The rewrite runs in a side thread: a hidden fork of your thread. It sees the conversation and can use the thread's tools,
so the rewrite fits your project. Your thread itself gets no message and no turn from it. Archiving or deleting your
thread also removes the side thread.

The side thread uses your thread's agent and model, so each rewrite and each **Revise** costs tokens like any other turn
of that agent. The first rewrite in a long thread costs the most, because the fork reads the whole conversation. On
Prime Agent that first turn costs more than it should: Prime starts a new session for the fork and cannot reuse its
prompt cache.

## Short replies and long rewrites

Promptsmith tries not to make your prompt worse.

- **Short follow-ups are left alone.** A draft of 25 words or fewer, with no `+directive`, in a thread that already has a conversation, is a reply, not a new task. The popup shows it unchanged with "Short follow-up: left as is". Click **Send** to send it, or **Rewrite anyway**. A `+directive` always rewrites.
- **Rewrites stay short.** The side thread is asked to keep the scope of your draft, to put anything it had to assume on a last line that starts `Assumptions (correct me):`, and to stay under four times your word count (never under 80 words). A rewrite over that limit is sent back once to be shortened. If it is still too long, **Replace draft** and **Send** stay off until you revise it.
- **Lost words get a warning.** If the rewrite drops a word that sets scope (only, never, without, except, at least, all) or a number from your draft, a warning shows above the buttons.

## Local log (off by default)

Turn on **Settings > Promptsmith > Keep a local log of rewrites** to see how rewrites work out for you. Each event adds one JSON line to `~/.config/bb-promptsmith/rewrites.jsonl`. `BB_PROMPTSMITH_DIR` and `XDG_CONFIG_HOME` move it. The folder is readable only by you, and nothing is sent anywhere.

It stores your draft and directives, each rewrite with its word count and check result, your revisions, what you did (replace, send, dismiss, left as is), and the next message you sent in that thread with a tag for how it relates to the rewrite. These texts can hold anything you wrote, so treat the file as private. Turn the setting off to stop, and delete the file to erase it.

## Works with

Promptsmith forks the thread with bb's own fork call, the same one bb's side chat uses. It has no code for a specific agent, so any bb agent that supports forks works.

- **Prime Agent** and **Codex**: checked.
- Claude Code, Pi and others: expected to work, not checked.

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
