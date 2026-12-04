# Promptsmith for bb

Turn a quick draft in bb's composer into a clear prompt, written by the thread's own agent, before you send it.

![Promptsmith popup: a short draft and the rewrite below it](docs/screenshots/popup.png)

## Install

1. In bb, open **Plugins**, search for **Promptsmith**, and click **Install**.
2. Open any thread and type a draft in the composer.
3. Press **Ctrl+Shift+P**, or choose **Promptsmith…** in the composer's **+** menu.

You need bb 0.51 or newer. Promptsmith has no model or sign-in of its own; it uses the agent of the thread you are in.

## What you get

- **A rewrite in one step:** the rewrite streams into a popup. **Replace draft** puts it in the composer, **Send** sends
  it, **Revise** asks for changes.
- **A rewrite that knows your project:** it runs in a hidden copy of your thread, so it sees the conversation and the
  thread's tools. Your thread gets no message and no turn from it.
- **No prompt bloat:** short follow-ups are left as they are, rewrites keep the scope and stay short, and anything the
  rewrite assumed is listed on a last line for you to correct.
- **Directives:** start a draft with `+sharpen`, `+adversarial`, `+ascii` and four more to steer the rewrite, or add
  your own as Markdown files.
- **An optional local log:** off by default; when on, it keeps your drafts, rewrites and choices in a file on your
  machine.

![The directive list with built-in labels](docs/screenshots/directives.png)

**Cost:** the rewrite uses the thread's model, so it costs tokens like any other turn of that agent. It works with any
bb agent that supports forks; it is checked with Prime Agent and Codex.

## Docs

[Using Promptsmith](docs/USAGE.md) · [Directives](docs/DIRECTIVES.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) ·
[Security](SECURITY.md) · [Changelog](CHANGELOG.md)

## License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Not made or endorsed by the bb team.
