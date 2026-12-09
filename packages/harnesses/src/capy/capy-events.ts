import { Option, Schema } from "effect";
import type { Framed } from "../harness";
import { harnessError } from "../harness-error";
import type { AgentFailure } from "../schema/agent-rejected";
import { RunStepId } from "../schema/harness-event";
import type { RunState } from "../schema/run-state";
import type { SseFrame } from "../schema/sse";
import type { Decoded } from "../sse-frames";
import { stepKind } from "../step-kind";
import {
  AssistantFrame,
  ErrorFrame,
  StatusFrame,
  ToolCallFrame,
  TranscriptFrame,
} from "./capy-frames";

const STATES: ReadonlyMap<string, RunState> = new Map([
  ["working", "working"],
  ["waiting", "needs_input"],
  ["idle", "review"],
  ["failed", "failed"],
  ["archived", "done"],
]);

const FAILURES: ReadonlyMap<string, AgentFailure> = new Map([
  ["unauthorized", "unauthorized"],
  ["forbidden", "rejected"],
  ["rate_limited", "rate_limited"],
  ["not_found", "rejected"],
  ["invalid_request", "rejected"],
]);

const json = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.decodeUnknownOption(Schema.parseJson(schema));

const decodeStatus = json(StatusFrame);
const decodeTranscript = json(TranscriptFrame);
const decodeAssistant = json(AssistantFrame);
const decodeToolCall = json(ToolCallFrame);
const decodeError = json(ErrorFrame);

const stepTitle = (text: string | undefined, tool: string) =>
  text?.trim() || tool;

const SECOND_MS = 1000;

const innerTools = (calls: TranscriptFrame["calls"], tool: string) =>
  [...new Set((calls ?? []).map((call) => call.tool))]
    .filter((name) => name !== tool)
    .join(", ");

const seconds = (calls: TranscriptFrame["calls"]) => {
  const ms = (calls ?? []).reduce(
    (total, { durationMs }) =>
      typeof durationMs === "number" && Number.isFinite(durationMs)
        ? total + durationMs
        : total,
    0
  );
  return ms > 0 ? `${(ms / SECOND_MS).toFixed(1)}s` : "";
};

const toolStep = (entry: TranscriptFrame, tool: string) => {
  const described = entry.text?.trim() ?? "";
  const inner = innerTools(entry.calls, tool);
  const summary = [described === "" ? "" : inner, seconds(entry.calls)]
    .filter((part) => part !== "")
    .join(" · ");
  return {
    title: described || inner || tool,
    ...(summary === "" ? {} : { summary }),
  };
};

const framed = (
  event: Framed["event"],
  key: string | null,
  cursor: Option.Option<string> = Option.none()
): Framed => ({ event, key, cursor });

const fromTranscript = (
  entry: TranscriptFrame,
  cursor: Option.Option<string>
): readonly Framed[] => {
  if (entry.source === "assistant") {
    return [
      framed(
        {
          _tag: "TextDone",
          partId: entry.callId ?? entry.id,
          text: entry.text ?? "",
        },
        `t:${entry.id}`,
        cursor
      ),
    ];
  }
  if (entry.source === "user") {
    return [
      framed(
        {
          _tag: "UserMessage",
          messageId: entry.id,
          text: entry.text ?? "",
          by: entry.authorName ?? "Capy",
          via: "vendor",
        },
        `u:${entry.id}`,
        cursor
      ),
    ];
  }
  if (entry.source === "tool") {
    const tool = entry.tool ?? "tool";
    const stepId = RunStepId.make(entry.callId ?? entry.id);
    const step = toolStep(entry, tool);
    return [
      framed(
        {
          _tag: "StepStarted",
          stepId,
          kind: stepKind(tool),
          title: step.title,
        },
        `s:${stepId}`
      ),
      framed(
        { _tag: "StepFinished", stepId, outcome: "ok", ...step },
        `f:${stepId}`,
        cursor
      ),
    ];
  }
  return Option.isSome(cursor) ? [framed(null, null, cursor)] : [];
};

export const capyDecoder = () => {
  const offsets = new Map<string, number>();
  return (frame: SseFrame): Decoded => {
    const cursor = Option.fromNullable(frame.id);
    switch (frame.event) {
      case "status":
        return Option.match(
          Option.flatMap(decodeStatus(frame.data), ({ status }) =>
            Option.fromNullable(STATES.get(status))
          ),
          {
            onNone: () => [],
            onSome: (state) => [framed({ _tag: "StateChanged", state }, null)],
          }
        );
      case "assistant":
        return Option.match(decodeAssistant(frame.data), {
          onNone: () => [],
          onSome: ({ callId, text }) => {
            const offset = offsets.get(callId) ?? 0;
            offsets.set(callId, offset + text.length);
            return [
              framed(
                { _tag: "TextDelta", partId: callId, delta: text },
                `d:${callId}:${offset}`
              ),
            ];
          },
        });
      case "tool_call":
        return Option.match(decodeToolCall(frame.data), {
          onNone: () => [],
          onSome: ({ callId, name, text }) => [
            framed(
              {
                _tag: "StepStarted",
                stepId: RunStepId.make(callId),
                kind: stepKind(name),
                title: stepTitle(text, name),
              },
              `s:${callId}`
            ),
          ],
        });
      case "transcript":
        return Option.match(decodeTranscript(frame.data), {
          onNone: () => [],
          onSome: (entry) => fromTranscript(entry, cursor),
        });
      case "done":
        return [{ event: null, key: null, cursor: Option.none(), end: true }];
      case "error":
        return Option.match(decodeError(frame.data), {
          onNone: () => harnessError("unavailable", "Capy stream failed"),
          onSome: ({ code, message }) =>
            harnessError(FAILURES.get(code) ?? "unavailable", message),
        });
      default:
        return [];
    }
  };
};
