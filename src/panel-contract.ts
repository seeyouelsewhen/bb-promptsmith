// The calls between the popup and the server.
import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

const directivesSchema = z.object({
  directives: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      research: z.boolean(),
      broken: z.boolean(),
      builtin: z.boolean(),
    }),
  ),
  /** Where the user's own directive files go. */
  folder: z.string(),
});
export type PromptsmithDirectives = z.infer<typeof directivesSchema>;
const answerSchema = z.object({ status: z.enum(["working", "ready", "failed"]), text: z.string() });
export type PromptsmithAnswer = z.infer<typeof answerSchema>;

export const promptsmithContract = defineRpcContract({
  directives: { input: z.object({ threadId: z.string() }), output: directivesSchema },
  /** Forks the thread to rewrite a draft; the popup then shows the fork with ThreadChat. */
  start: {
    input: z.object({ threadId: z.string(), draft: z.string(), directives: z.array(z.string()) }),
    output: z.object({ forkId: z.string(), research: z.boolean() }),
  },
  /** The fork's state and latest answer: what Replace draft and Send use. */
  answer: { input: z.object({ forkId: z.string(), settled: z.number().optional() }), output: answerSchema },
  revise: { input: z.object({ forkId: z.string(), feedback: z.string() }), output: z.null() },
  /** The draft was sent or the popup closed: stop and archive the fork. */
  close: { input: z.object({ forkId: z.string() }), output: z.null() },
});
