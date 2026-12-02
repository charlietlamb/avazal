import { Clarify, Described } from "@avazal/schema/ambient/triggers/describe";
import type { PromptRef } from "@avazal/schema/ambient/triggers/prompt";
import { Option, Schema } from "effect";
import type { DraftPrompt } from "../prompts/prompt";
import { TRIGGER_DESCRIBE_SYSTEM } from "./describe-system";

export const DescribeOutput = Schema.Struct({
  answer: Schema.Union(Described, Clarify),
});

export const describePrompt = (
  text: string,
  refs: readonly PromptRef[],
  current: Option.Option<Described>,
  me: readonly string[] = []
): DraftPrompt => ({
  system: TRIGGER_DESCRIBE_SYSTEM,
  user: JSON.stringify({
    request: text,
    ...(refs.length === 0
      ? {}
      : {
          references: refs.map(({ id, kind, label }) => ({
            kind,
            label,
            ...(me.includes(id) ? { me: true } : {}),
          })),
        }),
    ...Option.match(current, {
      onNone: () => ({}),
      onSome: (rule) => ({ current: rule }),
    }),
  }),
});
