import { Option, Schema } from "effect";
import type { Framed } from "../harness";
import { harnessError } from "../harness-error";
import type { AgentFailure } from "../schema/agent-rejected";
import { RunStepId } from "../schema/harness-event";
import type { RunState } from "../schema/run-state";
import type { SseFrame } from "../schema/sse";
import type { Decoded } from "../sse-frames";
import { stepKind } from "../step-kind";

export const CursorAgent = Schema.Struct({
  id: Schema.String,
  url: Schema.optional(Schema.String),
  latestRunId: Schema.optional(Schema.String),
});

export const CursorRun = Schema.Struct({
  id: Schema.String,
  status: Schema.String,
  git: Schema.optional(
    Schema.Struct({
      branches: Schema.Array(
        Schema.Struct({ prUrl: Schema.optional(Schema.String) })
      ),
    })
  ),
});

const StatusFrame = Schema.Struct({ status: Schema.String });
const AssistantFrame = Schema.Struct({ text: Schema.String });
const ToolCallFrame = Schema.Struct({
  callId: Schema.String,
  name: Schema.String,
  status: Schema.String,
  args: Schema.optional(Schema.Unknown),
  result: Schema.optional(Schema.Unknown),
});
const ErrorFrame = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
});

const STATES: ReadonlyMap<string, RunState> = new Map([
  ["CREATING", "working"],
  ["RUNNING", "working"],
  ["WAITING_FOR_BACKGROUND_WORK", "working"],
  ["FINISHED", "review"],
  ["CANCELLED", "review"],
  ["ERROR", "failed"],
  ["EXPIRED", "done"],
]);

const FAILURES: ReadonlyMap<string, AgentFailure> = new Map([
  ["unauthorized", "unauthorized"],
  ["forbidden", "rejected"],
  ["not_found", "rejected"],
  ["rate_limited", "rate_limited"],
  ["stream_expired", "rejected"],
  ["invalid_last_event_id", "rejected"],
]);

const json = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.decodeUnknownOption(Schema.parseJson(schema));

const decodeStatus = json(StatusFrame);
const decodeAssistant = json(AssistantFrame);
const decodeToolCall = json(ToolCallFrame);
const decodeError = json(ErrorFrame);

const cursorState = (status: string) => Option.fromNullable(STATES.get(status));

const detailOf = (args: unknown) =>
  args !== null && typeof args === "object"
    ? Object.values(args).find(
        (value): value is string => typeof value === "string"
      )
    : undefined;

const failedResult = (result: unknown) =>
  result !== null && typeof result === "object" && "error" in result;

export const cursorDecoder = () => {
  let part: string | null = null;
  let text = "";

  const close = (): Framed[] => {
    if (part === null) {
      return [];
    }
    const done: Framed = {
      event: { _tag: "TextDone", partId: part, text },
      key: `t:${part}`,
      cursor: Option.none(),
    };
    part = null;
    text = "";
    return [done];
  };

  return (frame: SseFrame): Decoded => {
    const cursor = Option.fromNullable(frame.id);
    switch (frame.event) {
      case "status":
        return Option.match(
          Option.flatMap(decodeStatus(frame.data), ({ status }) =>
            cursorState(status)
          ),
          {
            onNone: () => [],
            onSome: (state) => [
              ...close(),
              {
                event: { _tag: "StateChanged", state },
                key: null,
                cursor,
              },
            ],
          }
        );
      case "assistant":
        return Option.match(decodeAssistant(frame.data), {
          onNone: () => [],
          onSome: (said) => {
            part ??= `a:${frame.id ?? text.length}`;
            text += said.text;
            return [
              {
                event: { _tag: "TextDelta", partId: part, delta: said.text },
                key: frame.id === null ? null : `d:${frame.id}`,
                cursor,
              },
            ];
          },
        });
      case "tool_call":
        return Option.match(decodeToolCall(frame.data), {
          onNone: () => [],
          onSome: (call): Framed[] =>
            call.status === "completed"
              ? [
                  {
                    event: {
                      _tag: "StepFinished",
                      stepId: RunStepId.make(call.callId),
                      outcome: failedResult(call.result) ? "failed" : "ok",
                    },
                    key: `f:${call.callId}`,
                    cursor,
                  },
                ]
              : [
                  ...close(),
                  {
                    event: {
                      _tag: "StepStarted",
                      stepId: RunStepId.make(call.callId),
                      kind: stepKind(call.name),
                      title: call.name,
                      detail: detailOf(call.args),
                    },
                    key: `s:${call.callId}`,
                    cursor,
                  },
                ],
        });
      case "error":
        return Option.match(decodeError(frame.data), {
          onNone: () => harnessError("unavailable", "Cursor stream failed"),
          onSome: ({ code, message }) =>
            harnessError(FAILURES.get(code) ?? "unavailable", message),
        });
      case "done":
        return [
          ...close(),
          { event: null, key: null, cursor: Option.none(), end: true },
        ];
      default:
        return [];
    }
  };
};
