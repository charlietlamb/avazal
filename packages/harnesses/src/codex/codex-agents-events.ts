import { Option, Schema } from "effect";
import type { Framed } from "../harness";
import type { HarnessEvent } from "../schema/harness-event";
import { RunStepId } from "../schema/harness-event";
import type { RunState } from "../schema/run-state";
import type { SseFrame } from "../schema/sse";
import { stepKind } from "../step-kind";

const Part = Schema.Struct({
  type: Schema.String,
  text: Schema.optional(Schema.String),
});

export const CodexItem = Schema.Struct({
  id: Schema.optional(Schema.NullOr(Schema.String)),
  type: Schema.String,
  role: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
  content: Schema.optional(Schema.Array(Part)),
  command: Schema.optional(Schema.String),
  output: Schema.optional(Schema.Unknown),
  exit_code: Schema.optional(Schema.NullOr(Schema.Number)),
  name: Schema.optional(Schema.String),
  server_label: Schema.optional(Schema.String),
  action: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        query: Schema.optional(Schema.NullOr(Schema.String)),
        url: Schema.optional(Schema.NullOr(Schema.String)),
      })
    )
  ),
});
export type CodexItem = typeof CodexItem.Type;

export const CodexTurn = Schema.Struct({
  id: Schema.String,
  status: Schema.String,
  subagent_id: Schema.optional(Schema.NullOr(Schema.String)),
  error: Schema.optional(
    Schema.NullOr(Schema.Struct({ message: Schema.String }))
  ),
});
export type CodexTurn = typeof CodexTurn.Type;

const CodexEvent = Schema.Struct({
  type: Schema.String,
  event_id: Schema.optional(Schema.String),
  item_id: Schema.optional(Schema.String),
  delta: Schema.optional(Schema.String),
  item: Schema.optional(CodexItem),
  turn: Schema.optional(CodexTurn),
  error: Schema.optional(Schema.Struct({ message: Schema.String })),
  session: Schema.optional(
    Schema.Struct({ error: Schema.optional(Schema.NullOr(Schema.String)) })
  ),
});
type CodexEvent = typeof CodexEvent.Type;

export const decodeCodexItem = Schema.decodeUnknownOption(CodexItem);
const decodeCodexFrame = Schema.decodeUnknownOption(
  Schema.parseJson(CodexEvent)
);

const MAX_OUTPUT = 4000;
const PULL_URL = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g;
const FINISHED = new Set(["completed", "failed", "incomplete"]);

const TURN_ENDS: ReadonlyMap<string, RunState> = new Map([
  ["completed", "review"],
  ["cancelled", "review"],
  ["failed", "failed"],
]);

const framed = (event: HarnessEvent, key: string): Framed => ({
  event,
  key,
  cursor: Option.none(),
});

const ending = (event: HarnessEvent, key: string | null): Framed[] => [
  { event, key, cursor: Option.none(), end: true },
];

const textOf = (item: CodexItem) =>
  (item.content ?? []).flatMap((part) => part.text ?? []).join("");

const outputOf = (item: CodexItem) =>
  typeof item.output === "string" ? item.output.slice(0, MAX_OUTPUT) : "";

const pullRequests = (text: string): Framed[] =>
  [...new Set(text.match(PULL_URL) ?? [])].map((url) =>
    framed({ _tag: "PullRequest", url }, `pr:${url}`)
  );

const stepTitle = (item: CodexItem) =>
  item.command ??
  item.action?.query ??
  item.action?.url ??
  ([item.server_label, item.name].filter(Boolean).join(".") || item.type);

const succeeded = (item: CodexItem) =>
  item.status === "completed" &&
  (item.exit_code === undefined ||
    item.exit_code === null ||
    item.exit_code === 0);

const step = (item: CodexItem, stepId: RunStepId): Framed[] => {
  const output = outputOf(item);
  return [
    framed(
      {
        _tag: "StepStarted",
        stepId,
        kind:
          item.type === "command_execution"
            ? "run"
            : stepKind(item.name ?? item.type),
        title: stepTitle(item),
      },
      `s:${stepId}`
    ),
    ...(FINISHED.has(item.status ?? "")
      ? [
          ...(output === ""
            ? []
            : [
                framed(
                  { _tag: "StepOutput", stepId, chunk: output },
                  `o:${stepId}`
                ),
              ]),
          framed(
            {
              _tag: "StepFinished",
              stepId,
              outcome: succeeded(item) ? "ok" : "failed",
            },
            `f:${stepId}`
          ),
          ...pullRequests(output),
        ]
      : []),
  ];
};

const STEPS = new Set([
  "command_execution",
  "function_call",
  "mcp_call",
  "web_search_call",
]);

export const fromCodexItem = (item: CodexItem): readonly Framed[] => {
  const id = item.id;
  if (id === undefined || id === null) {
    return [];
  }
  if (item.type === "message" && item.role === "assistant") {
    return FINISHED.has(item.status ?? "")
      ? [
          framed(
            { _tag: "TextDone", partId: id, text: textOf(item) },
            `t:${id}`
          ),
          ...pullRequests(textOf(item)),
        ]
      : [];
  }
  return STEPS.has(item.type) ? step(item, RunStepId.make(id)) : [];
};

const isRoot = (turn: CodexTurn) =>
  turn.subagent_id === undefined || turn.subagent_id === null;

export const fromCodexTurn = (turn: CodexTurn): readonly Framed[] => {
  const state = TURN_ENDS.get(turn.status);
  if (!isRoot(turn) || state === undefined) {
    return [];
  }
  const detail = turn.error?.message;
  return ending(
    { _tag: "StateChanged", state, ...(detail ? { detail } : {}) },
    `turn:${turn.id}:${turn.status}`
  );
};

const failed = (detail: string): Framed[] =>
  ending({ _tag: "StateChanged", state: "failed", detail }, null);

const fromCodexEvent = (event: CodexEvent): readonly Framed[] => {
  switch (event.type) {
    case "agent.session.turn.created":
    case "agent.session.turn.in_progress":
      return event.turn !== undefined && isRoot(event.turn)
        ? [
            {
              event: { _tag: "StateChanged", state: "working" },
              key: null,
              cursor: Option.none(),
            },
          ]
        : [];
    case "agent.session.turn.completed":
    case "agent.session.turn.cancelled":
    case "agent.session.turn.failed":
      return event.turn === undefined ? [] : fromCodexTurn(event.turn);
    case "agent.session.turn.item.added":
    case "agent.session.turn.item.done":
      return event.item === undefined ? [] : fromCodexItem(event.item);
    case "agent.session.requires_action":
      return ending({ _tag: "StateChanged", state: "needs_input" }, null);
    case "agent.session.budget_reached":
      return ending(
        {
          _tag: "StateChanged",
          state: "needs_input",
          detail: "Budget reached",
        },
        null
      );
    case "agent.session.failed":
      return failed(event.session?.error ?? "The Codex session failed");
    case "agent.session.environment.failed":
      return failed("The Codex environment failed to start");
    case "error":
      return failed(event.error?.message ?? "Codex reported an error");
    default:
      return [];
  }
};

export const codexDecoder = () => {
  const offsets = new Map<string, number>();
  return (frame: SseFrame): readonly Framed[] =>
    Option.match(decodeCodexFrame(frame.data), {
      onNone: () => [],
      onSome: (event) => {
        if (event.type !== "agent.session.turn.output_text.delta") {
          return fromCodexEvent(event);
        }
        const partId = event.item_id;
        const delta = event.delta;
        if (partId === undefined || delta === undefined || delta === "") {
          return [];
        }
        const offset = offsets.get(partId) ?? 0;
        offsets.set(partId, offset + delta.length);
        return [
          framed({ _tag: "TextDelta", partId, delta }, `d:${partId}:${offset}`),
        ];
      },
    });
};
