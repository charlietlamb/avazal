import { LedgerGithubWhen } from "@avazal/triggers/schema/github-when";
import {
  TriggerName,
  TriggerPrompt,
} from "@avazal/triggers/schema/trigger-text";
import { Schema } from "effect";
import { WorkId } from "./ids";

export const LedgerTriggerDraft = Schema.Struct({
  name: TriggerName,
  scope: Schema.Literal("personal"),
  when: Schema.Struct({ sources: Schema.Tuple(LedgerGithubWhen) }),
  prompt: TriggerPrompt,
  routes: Schema.Tuple(Schema.TaggedStruct("Me", {})),
  origin: Schema.optional(Schema.Struct({ chainId: WorkId })),
}).annotations({
  identifier: "LedgerTriggerDraft",
  description:
    "A trigger's name, when and note. The note is sent to its owner when it fires.",
});
export type LedgerTriggerDraft = typeof LedgerTriggerDraft.Type;
