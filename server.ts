import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { join } from "node:path";
import { packageDirectiveFiles } from "./src/directive-packages.js";
import { forkSdk, userMessages } from "./src/fork-sdk.js";
import { promptsmithContract } from "./src/panel-contract.js";
import { reviseMessage } from "./src/promptsmith-draft.js";
import { Promptsmith } from "./src/promptsmith-server.js";
import { agentDir, buildFork, defaultSources, directiveMenu, ownDir, ownSource } from "./src/promptsmith.js";
import { NextMessage, UsageLog } from "./src/usage-log.js";

export default function plugin(bb: BbPluginApi): void {
  const settings = bb.settings.define({
    keepLog: {
      type: "boolean",
      label: "Keep a local log of rewrites",
      description:
        "Off by default. When on, each rewrite is written to rewrites.jsonl in the Promptsmith folder (~/.config/bb-promptsmith): your draft, the rewrite, your revisions, what you did with it, and the next message you sent in that thread. The file stays on this machine and only you can read it. Delete the file to erase it.",
      default: false,
    },
  });
  const log = new UsageLog(join(ownDir(), "rewrites.jsonl"), async () => (await settings.get()).keepLog);
  const next = new NextMessage(log, (threadId, afterSeq) => userMessages(bb, threadId, afterSeq));
  const promptsmith = new Promptsmith(forkSdk(bb), log, next);
  const packageFiles = () => packageDirectiveFiles(agentDir(), null);
  bb.rpc.register(promptsmithContract, {
    directives: () => ({
      directives: directiveMenu(defaultSources(), packageFiles()),
      folder: ownSource().directives,
    }),
    start: ({ threadId, draft, directives, rewriteAnyway }) =>
      promptsmith.start(threadId, { draft, directives, rewriteAnyway }, (input) =>
        buildFork(input.draft, { directives: input.directives, packageFiles: packageFiles() }),
      ),
    answer: ({ forkId }) => promptsmith.answer(forkId),
    async revise({ forkId, feedback }) {
      await promptsmith.revise(forkId, feedback, reviseMessage);
      return null;
    },
    async finish({ threadId, forkId, action, text, draft }) {
      await promptsmith.finish(threadId, forkId, action, text, draft);
      return null;
    },
  });
  bb.events.on("experimental_thread.events", ({ thread }) => next.seen(thread.id));
  for (const type of ["thread.archived", "thread.deleted"] as const)
    bb.events.on(type, ({ thread }) => promptsmith.closeFor(thread.id));
}
