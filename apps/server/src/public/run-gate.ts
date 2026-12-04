import { asksFirst } from "@avazal/agent-api/asks-first";
import { riskOf } from "@avazal/agent-api/risk-of";
import type { RunRow } from "@avazal/agents/repositories/run-rows";
import { Asks } from "@avazal/agents/services/asks";
import type { ToolInput } from "@avazal/schema/agents/runs/events";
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
  operationNamed,
  type PublicOperation,
  personTools,
  triggerTools,
} from "@avazal/schema/public/catalog";
import {
  conceptOf,
  parseTarget,
  placeOf,
  type Target,
  targetIn,
} from "@avazal/schema/public/ids";
import { Context, Data, Effect, Equal, Layer, Option, Schema } from "effect";

export interface ToolCall {
  readonly input: ToolInput;
  readonly tool: string;
}

export type Refusal = ToolNotGranted | OutsideRun | AskFirst;

export class RunGate extends Context.Tag("@avazal/server/RunGate")<
  RunGate,
  {
    readonly authorize: (
      grant: RunGrant,
      call: ToolCall
    ) => Effect.Effect<PublicOperation, Refusal>;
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

const fits = (place: RunPlace, input: ToolInput) =>
  place.task === undefined &&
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

const aimsAtTask = (input: ToolInput) =>
  Option.exists(targetIn(input), (target) => conceptOf(target) === "tasks");

const same = (left: Target, right: Target) =>
  Equal.equals(Data.struct(left), Data.struct(right));

const listOf = (target: Target): Option.Option<Target> =>
  target._tag === "ListItem"
    ? Option.some({
        _tag: "ChatFile",
        conversationId: target.conversationId,
        fileId: target.fileId,
      })
    : Option.none();

const pinnedPair = (place: RunPlace, input: ToolInput) =>
  place.task === undefined
    ? Option.none()
    : Option.all([parseTarget(place.task), targetIn(input)]);

const pinnedTo = (place: RunPlace, input: ToolInput) =>
  Option.exists(pinnedPair(place, input), ([pinned, target]) =>
    same(pinned, target)
  );

const readsPinned = (place: RunPlace, input: ToolInput) =>
  Option.exists(
    pinnedPair(place, input),
    ([pinned, target]) =>
      same(pinned, target) ||
      Option.exists(listOf(pinned), (list) => same(list, target))
  );

const withinInputs = (place: RunPlace, input: ToolInput) =>
  place.inputs === undefined ||
  Object.keys(input).every((key) => place.inputs?.includes(key));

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
  if ((grant.places ?? []).some((place) => readsPinned(place, input))) {
    return true;
  }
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

const covers = (place: RunPlace, input: ToolInput) =>
  place.task === undefined
    ? !aimsAtTask(input) &&
      Option.exists(placeOf(input), (at) => at.conversationId !== undefined) &&
      postsInto(place, input)
    : pinnedTo(place, input) && withinInputs(place, input);

const preapproved = (
  grant: RunGrant,
  operation: PublicOperation,
  input: ToolInput
) =>
  (grant.preapproved ?? []).some((name) => name === operation.name) &&
  (grant.places ?? []).some(
    (place) => place.ask !== true && covers(place, input)
  );

const asksOwner = (grant: RunGrant, input: ToolInput) =>
  (grant.places ?? []).some(
    (place) => place.ask === true && covers(place, input)
  );

const inside = (
  grant: RunGrant,
  operation: PublicOperation,
  input: ToolInput
) => {
  const risk = riskOf(operation, input);
  if (risk === "read") {
    return readable(grant, input);
  }
  const pins = (grant.places ?? []).filter(({ task }) => task !== undefined);
  if (
    pins.length > 0 &&
    aimsAtTask(input) &&
    !pins.some((place) => pinnedTo(place, input))
  ) {
    return false;
  }
  return (
    (risk === "outward"
      ? postsInto(grant.place, input)
      : fits(grant.place, input)) ||
    preapproved(grant, operation, input) ||
    asksOwner(grant, input)
  );
};

export const RunGateLive = Layer.effect(
  RunGate,
  Effect.gen(function* () {
    const asks = yield* Asks;

    const authorize = Effect.fn("RunGate.authorize")(function* (
      grant: RunGrant,
      { tool, input }: ToolCall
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
            "This run can only read and act in the conversation, thread or task it was handed.",
        });
      }
      const action = { tool, input };
      if (
        (asksFirst(granted.value, input) ||
          ((riskOf(granted.value, input) === "outward" ||
            asksOwner(grant, input)) &&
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

    return RunGate.of({ authorize });
  })
);
