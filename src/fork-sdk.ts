// The fork's calls into the bb SDK (server side). Same call bb's side chat makes: a hidden fork owned by the source thread, with agent-only context.
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { ForkSdk } from "./promptsmith-server.js";

const text = (value: string) => [{ type: "text" as const, text: value, mentions: [] }];

export function forkSdk(bb: BbPluginApi): ForkSdk {
  const { threads } = bb.sdk;
  return {
    async fork({ sourceThreadId, context, message, title }) {
      const fork = await threads.fork({
        sourceThreadId,
        lifecycleOwnerThreadId: sourceThreadId,
        visibility: "hidden",
        title,
        agentContextSeed: [{ ...text(context)[0]!, visibility: "agent-only" }],
        input: text(message),
      });
      return fork.id;
    },
    async send(threadId, message) {
      await threads.send({ threadId, mode: "queue-if-active", input: text(message) });
    },
    async status(threadId) {
      return (await threads.get({ threadId })).status;
    },
    async output(threadId) {
      return (await threads.output({ threadId })).output ?? "";
    },
    async stop(threadId) {
      await threads.stop({ threadId });
    },
    async archive(threadId) {
      await threads.archive({ threadId });
    },
  };
}
