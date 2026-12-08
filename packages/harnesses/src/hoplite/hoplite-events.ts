import { Effect, Option, Schema } from "effect";
import type { Framed } from "../harness";
import type { HarnessError } from "../harness-error";
import { RunStepId } from "../schema/harness-event";
import type { RunState } from "../schema/run-state";
import type { SseFrame } from "../schema/sse";
import { stepKind } from "../step-kind";

export const HopliteEvent = Schema.Struct({
  id: Schema.String,
  type: Schema.String,
  cursor: Schema.String,
  runId: Schema.optionalWith(Schema.NullOr(Schema.String), {
    default: () => null,
  }),
  data: Schema.Struct({
    id: Schema.String,
    status: Schema.optional(Schema.String),
    role: Schema.optional(Schema.String),
  }),
});
export type HopliteEvent = typeof HopliteEvent.Type;

export const HopliteEvents = Schema.Struct({
  events: Schema.Array(HopliteEvent),
});

const HopliteMessage = Schema.Struct({
  id: Schema.String,
  runId: Schema.optionalWith(Schema.NullOr(Schema.String), {
    default: () => null,
  }),
  role: Schema.String,
  kind: Schema.optional(Schema.String),
  content: Schema.String,
  toolName: Schema.optional(Schema.String),
});
type HopliteMessage = typeof HopliteMessage.Type;

export const HopliteMessages = Schema.Struct({
  messages: Schema.Array(HopliteMessage),
});

export type Messages = Effect.Effect<readonly HopliteMessage[], HarnessError>;

type Frame = Omit<Framed, "cursor">;

const RUN_STATES: ReadonlyMap<string, RunState> = new Map([
  ["running", "working"],
  ["waiting", "needs_input"],
  ["completed", "review"],
  ["failed", "failed"],
  ["cancelled", "cancelled"],
]);

const END: Framed = {
  event: null,
  key: null,
  cursor: Option.none(),
  end: true,
};

const decodeEvent = Schema.decodeUnknownOption(Schema.parseJson(HopliteEvent));

const withCursor = (
  frames: readonly Frame[],
  cursor: string
): readonly Framed[] =>
  frames.map((frame, index) => ({
    ...frame,
    cursor: index === frames.length - 1 ? Option.some(cursor) : Option.none(),
  }));

const messageFrames = (message: HopliteMessage): readonly Frame[] => {
  if (message.role === "assistant" && message.kind !== "thinking") {
    return [
      {
        event: { _tag: "TextDone", partId: message.id, text: message.content },
        key: `t:${message.id}`,
      },
    ];
  }
  if (message.role === "tool" && message.toolName !== undefined) {
    return [
      {
        event: {
          _tag: "StepStarted",
          stepId: RunStepId.make(message.id),
          kind: stepKind(message.toolName),
          title: message.toolName,
        },
        key: `s:${message.id}`,
      },
      {
        event: {
          _tag: "StepFinished",
          stepId: RunStepId.make(message.id),
          outcome: "ok",
        },
        key: `f:${message.id}`,
      },
    ];
  }
  return [];
};

const stateFrame = (event: HopliteEvent, state: RunState): Frame => ({
  event: { _tag: "StateChanged", state },
  key: `e:${event.id}`,
});

const runFrames = (messages: Messages, event: HopliteEvent, state: RunState) =>
  state === "working"
    ? Effect.succeed(withCursor([stateFrame(event, state)], event.cursor))
    : Effect.map(messages, (all) => [
        ...withCursor(
          [
            ...all
              .filter(({ runId }) => runId === event.runId)
              .flatMap(messageFrames),
            stateFrame(event, state),
          ],
          event.cursor
        ),
        END,
      ]);

export const hopliteFrames =
  (messages: Messages) =>
  (event: HopliteEvent): Effect.Effect<readonly Framed[], HarnessError> => {
    const state = event.type.startsWith("run.")
      ? RUN_STATES.get(event.data.status ?? "")
      : undefined;
    if (state !== undefined) {
      return runFrames(messages, event, state);
    }
    if (event.type === "message.persisted" && event.data.role !== "user") {
      return Effect.map(messages, (all) =>
        withCursor(
          all.filter(({ id }) => id === event.data.id).flatMap(messageFrames),
          event.cursor
        )
      );
    }
    return Effect.succeed([]);
  };

export const hopliteDecoder = (messages: Messages) => () => {
  const frames = hopliteFrames(messages);
  return (frame: SseFrame) =>
    Option.match(decodeEvent(frame.data), {
      onNone: () => [],
      onSome: frames,
    });
};
