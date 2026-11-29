import type { AskAction } from "@avazal/schema/agents/runs/events";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import { Schema } from "effect";

export const encodeIntent = Schema.encodeSync(
  Schema.parseJson(AssistantIntent)
);

export const callValue = (action: AskAction) =>
  encodeIntent({ _tag: "Call", action });
