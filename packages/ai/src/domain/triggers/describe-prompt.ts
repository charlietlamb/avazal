import { Clarify, Described } from "@avazal/schema/ambient/triggers/describe";
import { Option, Schema } from "effect";
import type { DraftPrompt } from "../prompts/prompt";
import { TRIGGER_DESCRIBE_SYSTEM } from "./describe-system";

export const DescribeOutput = Schema.Struct({
  answer: Schema.Union(Described, Clarify),
});

export const describePrompt = (
  text: string,
  current: Option.Option<Described>
): DraftPrompt => ({
  system: TRIGGER_DESCRIBE_SYSTEM,
  user: JSON.stringify({
    request: text,
    ...Option.match(current, {
      onNone: () => ({}),
      onSome: (rule) => ({ current: rule }),
    }),
  }),
});
