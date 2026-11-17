import type { RunEvent, StepKind } from "@avazal/schema/agents/runs/events";
import { Option, Schema } from "effect";

const Line = Schema.Struct({
  type: Schema.String,
  item: Schema.optional(
    Schema.Struct({
      id: Schema.String,
      type: Schema.String,
      text: Schema.optional(Schema.String),
      command: Schema.optional(Schema.String),
      aggregated_output: Schema.optional(Schema.String),
      status: Schema.optional(Schema.String),
    })
  ),
  error: Schema.optional(Schema.Struct({ message: Schema.String })),
});
const decode = Schema.decodeUnknownOption(Line);
const kinds: Readonly<Record<string, StepKind>> = {
  command_execution: "run",
  file_change: "edit",
  mcp_tool_call: "tool",
  web_search: "web",
};

export const codexEvents = (input: unknown): readonly RunEvent[] => {
  const parsed = decode(input);
  if (Option.isNone(parsed)) {
    return [];
  }
  const { type, item, error } = parsed.value;
  if (type === "turn.completed") {
    return [{ _tag: "StateChanged", state: "done" }];
  }
  if (type === "turn.failed" || type === "error") {
    return [
      {
        _tag: "StateChanged",
        state: "failed",
        detail: error?.message ?? "Codex failed.",
      },
    ];
  }
  if (item === undefined) {
    return [];
  }
  if (type === "item.completed" && item.type === "agent_message") {
    return [{ _tag: "TextDone", partId: item.id, text: item.text ?? "" }];
  }
  const kind = kinds[item.type];
  if (
    kind === undefined ||
    (type !== "item.started" && type !== "item.completed")
  ) {
    return [];
  }
  const started: RunEvent = {
    _tag: "StepStarted",
    stepId: item.id,
    kind,
    title: item.command ?? item.type.replaceAll("_", " "),
  };
  if (type === "item.started") {
    return [started];
  }
  return [
    started,
    ...(item.aggregated_output
      ? [
          {
            _tag: "StepOutput" as const,
            stepId: item.id,
            chunk: item.aggregated_output,
          },
        ]
      : []),
    {
      _tag: "StepFinished",
      stepId: item.id,
      outcome: item.status === "failed" ? "failed" : "ok",
    },
  ];
};
