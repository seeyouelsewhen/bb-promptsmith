import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { packageDirectiveFiles } from "./src/directive-packages.js";
import { forkSdk } from "./src/fork-sdk.js";
import { promptsmithContract } from "./src/panel-contract.js";
import { reviseMessage } from "./src/promptsmith-draft.js";
import { Promptsmith } from "./src/promptsmith-server.js";
import { agentDir, buildFork, defaultSources, directiveMenu, ownSource } from "./src/promptsmith.js";

export default function plugin(bb: BbPluginApi): void {
  const promptsmith = new Promptsmith(forkSdk(bb));
  const packageFiles = () => packageDirectiveFiles(agentDir(), null);
  bb.rpc.register(promptsmithContract, {
    directives: () => ({
      directives: directiveMenu(defaultSources(), packageFiles()),
      folder: ownSource().directives,
    }),
    start: ({ threadId, draft, directives }) =>
      promptsmith.start(threadId, { draft, directives }, (input) =>
        buildFork(input.draft, { directives: input.directives, packageFiles: packageFiles() }),
      ),
    answer: ({ forkId }) => promptsmith.answer(forkId),
    async revise({ forkId, feedback }) {
      await promptsmith.revise(forkId, feedback, reviseMessage);
      return null;
    },
    async close({ forkId }) {
      await promptsmith.close(forkId);
      return null;
    },
  });
  for (const type of ["thread.archived", "thread.deleted"] as const)
    bb.events.on(type, ({ thread }) => promptsmith.closeFor(thread.id));
}
