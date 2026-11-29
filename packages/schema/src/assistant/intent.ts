import { Schema } from "effect";
import { AskAction } from "../agents/runs/events";
import { MessageRef } from "../ambient/classification";

export const ModalKind = Schema.Literal(
  "shortcut",
  "edit_draft",
  "pick_agent",
  "settings"
);
export type ModalKind = typeof ModalKind.Type;

export const AssistantIntent = Schema.Union(
  Schema.TaggedStruct("Call", { action: AskAction }),
  Schema.TaggedStruct("OpenModal", {
    kind: ModalKind,
    ref: Schema.optional(MessageRef),
    draftId: Schema.optional(Schema.String),
  })
);
export type AssistantIntent = typeof AssistantIntent.Type;
