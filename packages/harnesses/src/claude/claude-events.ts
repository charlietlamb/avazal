import { Option, Schema } from "effect";
import type { Framed } from "../harness";
import type { HarnessEvent } from "../schema/harness-event";
import { RunStepId } from "../schema/harness-event";
import type { RunState } from "../schema/run-state";
import type { SseFrame } from "../schema/sse";
import { stepKind } from "../step-kind";

const Block = Schema.Struct({
  type: Schema.String,
  text: Schema.optional(Schema.String),
});

export const ClaudeEvent = Schema.Struct({
  type: Schema.String,
  id: Schema.optional(Schema.String),
  content: Schema.optional(Schema.Union(Schema.String, Schema.Array(Block))),
  name: Schema.optional(Schema.String),
  input: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.Unknown })
  ),
  tool_use_id: Schema.optional(Schema.String),
  mcp_tool_use_id: Schema.optional(Schema.String),
  is_error: Schema.optional(Schema.Boolean),
  stop_reason: Schema.optional(
    Schema.NullOr(Schema.Struct({ type: Schema.String }))
  ),
  event_id: Schema.optional(Schema.String),
  delta: Schema.optional(
    Schema.Struct({ index: Schema.Number, content: Block })
  ),
});
export type ClaudeEvent = typeof ClaudeEvent.Type;

export const decodeClaudeEvent = Schema.decodeUnknownOption(ClaudeEvent);
const decodeClaudeFrame = Schema.decodeUnknownOption(
  Schema.parseJson(ClaudeEvent)
);

const MAX_OUTPUT = 4000;
const LONE_HIGH = /[\uD800-\uDBFF]$/;
const TITLE_FIELDS = [
  "command",
  "file_path",
  "path",
  "pattern",
  "url",
  "query",
];

const IDLE: ReadonlyMap<string, RunState> = new Map([
  ["end_turn", "review"],
  ["requires_action", "needs_input"],
  ["budget_reached", "needs_input"],
]);

const clip = (text: string) => {
  const head = text.slice(0, MAX_OUTPUT);
  return LONE_HIGH.test(head) ? head.slice(0, -1) : head;
};

const textOf = (content: ClaudeEvent["content"]) =>
  typeof content === "string"
    ? content
    : (content ?? []).flatMap((block) => block.text ?? []).join("");

const titleOf = (event: ClaudeEvent) => {
  const input = event.input ?? {};
  const field = TITLE_FIELDS.find((name) => typeof input[name] === "string");
  return field === undefined ? (event.name ?? "tool") : String(input[field]);
};

const cursorOf = (event: ClaudeEvent) => Option.fromNullable(event.id);

const one = (
  event: ClaudeEvent,
  run: HarnessEvent | null,
  end?: true
): Framed[] => [
  {
    event: run,
    key: run === null ? null : `c:${event.id ?? event.type}`,
    cursor: cursorOf(event),
    ...(end ? { end } : {}),
  },
];

const state = (
  event: ClaudeEvent,
  value: RunState,
  detail?: string
): Framed[] =>
  one(
    event,
    { _tag: "StateChanged", state: value, ...(detail ? { detail } : {}) },
    true
  );

const toolResult = (event: ClaudeEvent): Framed[] => {
  const toolId = event.tool_use_id ?? event.mcp_tool_use_id;
  if (toolId === undefined) {
    return one(event, null);
  }
  const stepId = RunStepId.make(toolId);
  const output = clip(textOf(event.content));
  return [
    ...(output === ""
      ? []
      : [
          {
            event: { _tag: "StepOutput" as const, stepId, chunk: output },
            key: `o:${event.id}`,
            cursor: Option.none(),
          },
        ]),
    ...one(event, {
      _tag: "StepFinished",
      stepId,
      outcome: event.is_error ? "failed" : "ok",
    }),
  ];
};

export const fromClaudeEvent = (event: ClaudeEvent): readonly Framed[] => {
  switch (event.type) {
    case "session.status_running":
    case "session.status_rescheduled":
      return one(event, { _tag: "StateChanged", state: "working" });
    case "session.status_idle": {
      const reason = event.stop_reason?.type ?? "end_turn";
      const detail = reason === "budget_reached" ? "Budget reached" : undefined;
      return state(event, IDLE.get(reason) ?? "review", detail);
    }
    case "session.status_terminated":
      return state(event, "failed", "The session ended");
    case "session.deleted":
      return state(event, "cancelled");
    case "agent.message":
      return one(event, {
        _tag: "TextDone",
        partId: event.id ?? "",
        text: textOf(event.content),
      });
    case "agent.tool_use":
    case "agent.mcp_tool_use":
    case "agent.custom_tool_use":
      return one(event, {
        _tag: "StepStarted",
        stepId: RunStepId.make(event.id ?? ""),
        kind: stepKind(event.name ?? ""),
        title: titleOf(event),
      });
    case "agent.tool_result":
    case "agent.mcp_tool_result":
      return toolResult(event);
    default:
      return event.id === undefined ? [] : one(event, null);
  }
};

const SETTLES = new Set([
  "session.status_idle",
  "session.status_terminated",
  "session.deleted",
]);
const WAKES = new Set([
  "session.status_running",
  "session.status_rescheduled",
  "user.message",
]);

export const isSettled = (history: readonly ClaudeEvent[]) =>
  history.reduce(
    (settled, { type }) => SETTLES.has(type) || (settled && !WAKES.has(type)),
    false
  );

export const claudeDecoder = () => {
  const offsets = new Map<string, number>();
  return (frame: SseFrame): readonly Framed[] =>
    Option.match(decodeClaudeFrame(frame.data), {
      onNone: () => [],
      onSome: (event) => {
        if (event.type !== "event_delta") {
          return fromClaudeEvent(event);
        }
        const partId = event.event_id;
        const delta = event.delta?.content.text;
        if (partId === undefined || delta === undefined) {
          return [];
        }
        const offset = offsets.get(partId) ?? 0;
        offsets.set(partId, offset + delta.length);
        return [
          {
            event: { _tag: "TextDelta", partId, delta },
            key: `d:${partId}:${offset}`,
            cursor: Option.none(),
          },
        ];
      },
    });
};
