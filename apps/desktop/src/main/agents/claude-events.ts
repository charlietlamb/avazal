import type { RunEvent } from "@avazal/schema/agents/runs/events";
import { Option, Schema } from "effect";

const Content = Schema.Struct({
  type: Schema.String,
  id: Schema.optional(Schema.String),
  tool_use_id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
  is_error: Schema.optional(Schema.Boolean),
});
const Line = Schema.Struct({
  type: Schema.String,
  uuid: Schema.optional(Schema.String),
  message: Schema.optional(
    Schema.Struct({
      id: Schema.optional(Schema.String),
      content: Schema.Array(Content),
    })
  ),
  result: Schema.optional(Schema.String),
  is_error: Schema.optional(Schema.Boolean),
});
const decode = Schema.decodeUnknownOption(Line);

export const claudeEvents = (input: unknown): readonly RunEvent[] => {
  const parsed = decode(input);
  if (Option.isNone(parsed)) {
    return [];
  }
  const line = parsed.value;
  if (line.type === "result") {
    return [
      {
        _tag: "StateChanged",
        state: line.is_error ? "failed" : "done",
        detail: line.result,
      },
    ];
  }
  if (line.type !== "assistant" && line.type !== "user") {
    return [];
  }
  return (line.message?.content ?? []).flatMap((part, index): RunEvent[] => {
    if (
      part.type === "text" &&
      line.type === "assistant" &&
      part.text !== undefined
    ) {
      return [
        {
          _tag: "TextDone",
          partId: `${line.message?.id ?? line.uuid ?? "message"}:${index}`,
          text: part.text,
        },
      ];
    }
    if (part.type === "tool_use" && part.id !== undefined) {
      return [
        {
          _tag: "StepStarted",
          stepId: part.id,
          kind: "tool",
          title: part.name ?? "Tool",
        },
      ];
    }
    if (part.type === "tool_result" && part.tool_use_id !== undefined) {
      return [
        {
          _tag: "StepFinished",
          stepId: part.tool_use_id,
          outcome: part.is_error ? "failed" : "ok",
        },
      ];
    }
    return [];
  });
};
