import type { RunRow } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Asks } from "@avazal/agents/services/asks";
import {
  type StepOutcome,
  type ToolInput,
  UndoToken,
} from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  type OrganizationId,
  RunApprovals,
  type RunGrant,
  type RunPlace,
} from "@avazal/schema/principal";
import {
  AskFirst,
  OutsideRun,
  ToolNotGranted,
} from "@avazal/schema/public/agent-authentication";
import {
  asksFirst,
  operationNamed,
  type PublicOperation,
  personTools,
  riskOf,
  triggerTools,
} from "@avazal/schema/public/catalog";
import { placeOf } from "@avazal/schema/public/ids";
import type { Risk } from "@avazal/schema/public/risk";
import { Context, Effect, Layer, Option, Schema } from "effect";

export class ToolFailed extends Schema.TaggedError<ToolFailed>()("ToolFailed", {
  tool: Schema.String,
  message: Schema.String,
}) {}

export class RunTools extends Context.Tag("@avazal/server/RunTools")<
  RunTools,
  {
    readonly invoke: (
      grant: RunGrant,
      operation: PublicOperation,
      input: ToolInput,
      stepId: string
    ) => Effect.Effect<unknown, ToolFailed>;
  }
>() {}

export interface ToolCall {
  readonly callId: string;
  readonly input: ToolInput;
  readonly tool: string;
}

export type Refusal = ToolNotGranted | OutsideRun | AskFirst;

export type GateError = Refusal | ToolFailed;

export class RunGate extends Context.Tag("@avazal/server/RunGate")<
  RunGate,
  {
    readonly authorize: (
      grant: RunGrant,
      call: Omit<ToolCall, "callId">
    ) => Effect.Effect<PublicOperation, Refusal>;
    readonly call: (
      grant: RunGrant,
      call: ToolCall
    ) => Effect.Effect<unknown, GateError>;
  }
>() {}

const decodeApprovals = Schema.decodeUnknownOption(RunApprovals);

export const grantFor = (
  row: Pick<RunRow, "id" | "organizationId" | "source" | "triggerId"> &
    Partial<Pick<RunRow, "preapproved" | "places" | "reads">>
): RunGrant => ({
  runId: row.id as AgentRunId,
  organizationId: row.organizationId as OrganizationId,
  place:
    row.source._tag === "ChatThread"
      ? {
          conversationId: row.source.conversationId,
          threadRootId: row.source.threadRootId,
        }
      : {},
  tools: row.triggerId === null ? personTools() : triggerTools(),
  ...Option.getOrElse(
    decodeApprovals({
      preapproved: row.preapproved,
      places: row.places,
      reads: row.reads,
    }),
    () => ({})
  ),
});

const PLACE_KEYS = ["conversationId", "threadId", "threadRootId"] as const;
const DETAIL_LENGTH = 120;

const fits = (place: RunPlace, input: ToolInput) =>
  Option.exists(placeOf(input), (at) =>
    PLACE_KEYS.every((key) => at[key] === undefined || at[key] === place[key])
  );

const keepsThread = (place: RunPlace, input: ToolInput) =>
  Option.exists(
    placeOf(input),
    (at) =>
      at.conversationId === undefined ||
      place.threadRootId === undefined ||
      at.threadRootId !== undefined
  );

const postsInto = (place: RunPlace, input: ToolInput) =>
  fits(place, input) && keepsThread(place, input);

const namesPlace = (input: ToolInput) =>
  Option.exists(placeOf(input), (at) =>
    PLACE_KEYS.some((key) => at[key] !== undefined)
  );

const conversationOf = (input: ToolInput) =>
  Option.flatMapNullable(placeOf(input), (at) =>
    at.threadId === undefined ? at.conversationId : undefined
  );

type ReadScope =
  | { readonly _tag: "Place" }
  | { readonly _tag: "Anywhere" }
  | { readonly _tag: "Named"; readonly reads: readonly string[] };

const readScopeOf = ({ reads }: RunGrant): ReadScope => {
  if (reads === undefined) {
    return { _tag: "Place" };
  }
  return reads === null ? { _tag: "Anywhere" } : { _tag: "Named", reads };
};

const readable = (grant: RunGrant, input: ToolInput) => {
  const scope = readScopeOf(grant);
  switch (scope._tag) {
    case "Anywhere":
      return true;
    case "Place":
      return fits(grant.place, input);
    default:
      return (
        namesPlace(input) &&
        ([grant.place, ...(grant.places ?? [])].some((each) =>
          fits(each, input)
        ) ||
          Option.exists(conversationOf(input), (conversationId) =>
            scope.reads.includes(conversationId)
          ))
      );
  }
};

const preapproved = (
  grant: RunGrant,
  operation: PublicOperation,
  input: ToolInput
) =>
  (grant.preapproved ?? []).some((name) => name === operation.name) &&
  Option.exists(placeOf(input), (at) => at.conversationId !== undefined) &&
  (grant.places ?? []).some((place) => postsInto(place, input));

const inside = (
  grant: RunGrant,
  operation: PublicOperation,
  input: ToolInput
) => {
  const risk = riskOf(operation, input);
  if (risk === "read") {
    return readable(grant, input);
  }
  return (
    (risk === "outward"
      ? postsInto(grant.place, input)
      : fits(grant.place, input)) || preapproved(grant, operation, input)
  );
};

const detailOf = (input: ToolInput) => {
  const text = JSON.stringify(input);
  return text.length > DETAIL_LENGTH
    ? `${text.slice(0, DETAIL_LENGTH - 1)}…`
    : text;
};

const decodeUndo = Schema.decodeUnknownOption(
  Schema.Struct({ undo: UndoToken })
);

const undoOf = (risk: Risk, result: unknown) =>
  risk === "inApp"
    ? Option.getOrUndefined(Option.map(decodeUndo(result), ({ undo }) => undo))
    : undefined;

export const RunGateLive = Layer.effect(
  RunGate,
  Effect.gen(function* () {
    const store = yield* RunStore;
    const asks = yield* Asks;
    const tools = yield* RunTools;

    const authorize = Effect.fn("RunGate.authorize")(function* (
      grant: RunGrant,
      { tool, input }: Omit<ToolCall, "callId">
    ) {
      const granted = Option.filter(
        operationNamed(tool),
        (operation) =>
          operation.risk === "outward" || grant.tools.includes(operation.name)
      );
      if (Option.isNone(granted)) {
        return yield* new ToolNotGranted({
          tool,
          message: `${tool} isn't available in this run. Use the tools listed for it.`,
        });
      }
      if (!inside(grant, granted.value, input)) {
        return yield* new OutsideRun({
          message:
            "This run can only read and act in the conversation or thread it was handed.",
        });
      }
      const action = { tool, input };
      if (
        (asksFirst(granted.value, input) ||
          (riskOf(granted.value, input) === "outward" &&
            !preapproved(grant, granted.value, input))) &&
        !(yield* asks.unlocks(grant.runId, action))
      ) {
        return yield* new AskFirst({
          action,
          message: `Call runs_ask with action ${JSON.stringify(action)} and wait for approval, then call ${tool} with the approved input.`,
        });
      }
      return granted.value;
    });

    const call = Effect.fn("RunGate.call")(function* (
      grant: RunGrant,
      { callId, tool, input }: ToolCall
    ) {
      const operation = yield* authorize(grant, { tool, input });
      const run = { id: grant.runId, organizationId: grant.organizationId };
      const stepId = `avazal:${callId}`;
      const finish = (
        outcome: StepOutcome,
        extra: { readonly summary?: string; readonly undo?: UndoToken }
      ) =>
        store.append(run, [
          {
            event: {
              _tag: "StepFinished",
              stepId,
              outcome,
              risk: riskOf(operation, input),
              ...extra,
            },
            key: `${stepId}:finished`,
          },
        ]);
      yield* store.append(run, [
        {
          event: {
            _tag: "StepStarted",
            stepId,
            kind: "tool",
            title: tool,
            detail: detailOf(input),
          },
          key: `${stepId}:started`,
        },
      ]);
      return yield* tools.invoke(grant, operation, input, stepId).pipe(
        Effect.tapBoth({
          onFailure: (error) => finish("failed", { summary: error.message }),
          onSuccess: (result) =>
            finish("ok", { undo: undoOf(riskOf(operation, input), result) }),
        })
      );
    });

    return RunGate.of({ authorize, call });
  })
);
