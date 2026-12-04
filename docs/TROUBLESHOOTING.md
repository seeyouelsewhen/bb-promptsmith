# Troubleshooting

- **Promptsmith… is greyed out.** The composer is empty. Type a draft first.
- **Nothing happens on Ctrl+Shift+P.** Click into the composer first. Another app or plugin may use the same shortcut: change it in bb's keyboard settings.
- **The popup says the rewrite failed.** The thread's agent returned an error. The popup shows it. Check that the thread's provider is signed in and works, then press **Revise** to try again.
- **My directive is missing.** Check the file name (`a-z`, `0-9`, `-`, starts with a letter) and the folder (see [Directives](DIRECTIVES.md#your-own-directives)). A file with broken front matter shows as "broken" with the reason.
- **My edit to a directive does not show.** Reopen the popup. Files are read each time it opens.
- **Prime Agent users:** directives you wrote for Prime's `/promptsmith` command in `~/.prime/agent/promptsmith/` work as they are.

Report problems with Promptsmith at https://github.com/seeyouelsewhen/bb-promptsmith/issues. Problems with an agent itself go to that agent's project.
