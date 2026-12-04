import { Effect } from "effect";
import { type Group, groupsFor } from "./candidates";
import { type CallRecord, cascade, type Decision } from "./cascade";
import { extract } from "./extract";
import type { OrgMember } from "./identity";
import { identityCases, judgeIdentities } from "./identity-suggest";
import { LinkJudge } from "./judge";
import type { LinkInput } from "./link-input";
import {
  decidedActors,
  inferredEdge,
  type OrgGraph,
  orgGraph,
  type View,
  workOf,
} from "./org-graph";
import { LinkPolicy } from "./policy";
import { PROMPT_VERSION } from "./prompts";
import { isBlocked, viewKey } from "./revise";
import {
  extractedRows,
  identityRow,
  inferredRow,
  mergedRow,
  workRows,
} from "./rows";
import {
  priorStacker,
  priorWeights,
  type ScorerWeights,
  type StackerWeights,
  weightsHash,
} from "./scorer";

export type { LinkRow } from "./rows";

export interface LinkerOptions {
  readonly ablate?: {
    readonly identity?: boolean;
    readonly inference?: boolean;
    readonly judge?: boolean;
  };
  readonly batchMargin?: number;
  readonly concurrency?: number;
  readonly context?: Iterable<LinkInput>;
  readonly freeText?: "extract" | "mention";
  readonly groupFilter?: (group: Group) => boolean;
  readonly groupsPerCall?: number;
  readonly members: readonly OrgMember[];
  readonly prior?: View;
  readonly stacker?: StackerWeights;
  readonly useEnvelopeRefs?: boolean;
  readonly weights?: ScorerWeights;
}

export const OVERSIZED_ANCHORS = 6;

const mergeBySeq = function* (a: Iterable<LinkInput>, b: Iterable<LinkInput>) {
  const left = a[Symbol.iterator]();
  const right = b[Symbol.iterator]();
  let l = left.next();
  let r = right.next();
  while (!(l.done && r.done)) {
    if (r.done || (!l.done && l.value.seq <= r.value.seq)) {
      yield l.value as LinkInput;
      l = left.next();
    } else {
      yield r.value;
      r = right.next();
    }
  }
};

const runsOf = (events: Iterable<LinkInput>, options: LinkerOptions) => {
  const primary = new Set<LinkInput>();
  const tagged = function* () {
    for (const input of events) {
      primary.add(input);
      yield input;
    }
  };
  return extract(
    options.context ? mergeBySeq(tagged(), options.context) : tagged(),
    {
      members: options.members,
      useEnvelopeRefs: options.useEnvelopeRefs ?? true,
      freeText: options.freeText ?? "mention",
      isPrimary: (input) => primary.has(input),
    }
  );
};

export const usageOf = (calls: readonly CallRecord[]) => ({
  calls: calls.length,
  cached: calls.filter((call) => call.cached).length,
  failed: calls.filter((call) => call.failure).length,
  inputTokens: calls.reduce((sum, call) => sum + call.inputTokens, 0),
  outputTokens: calls.reduce((sum, call) => sum + call.outputTokens, 0),
  costUsd: calls.reduce((sum, call) => sum + call.costUsd, 0),
  ms: calls.reduce((sum, call) => sum + call.ms, 0),
});

const refutedKeys = (decisions: readonly Decision[]) =>
  new Set(
    decisions
      .filter(
        (decision) =>
          !decision.chosen &&
          (decision.stage === "accept" ||
            (decision.stage === "judged" && decision.judge !== undefined))
      )
      .map((decision) => viewKey(decision.orgId, inferredEdge(decision).key))
  );

const candidateGroups = (
  { run, trusted }: OrgGraph,
  filter: LinkerOptions["groupFilter"]
) =>
  groupsFor(run.orgId, run.state.index, trusted, run.requests).flatMap(
    (group) => {
      const source = group.source.subject;
      const candidates = group.candidates.filter(
        (candidate) => !trusted.isApart(source, candidate.target.subject)
      );
      return run.primary.has(source) &&
        candidates.length > 0 &&
        (filter?.(group) ?? true)
        ? [{ ...group, candidates }]
        : [];
    }
  );

export const linkerVersionOf = (
  weights: ScorerWeights,
  stacker: StackerWeights,
  judgeModel: string | undefined
) =>
  `linker@2/scorer@${weightsHash(weights, stacker)}/${PROMPT_VERSION}/judge:${(judgeModel ?? "none").slice(0, 60)}`;

export const runLinker = (
  events: Iterable<LinkInput>,
  options: LinkerOptions
) =>
  Effect.gen(function* () {
    const policy = yield* LinkPolicy;
    const judge = yield* LinkJudge;
    const ablate = options.ablate ?? {};
    const view: View = options.prior ?? new Map();
    const weights = options.weights ?? priorWeights;
    const stacker = options.stacker ?? priorStacker;
    const version = linkerVersionOf(
      weights,
      stacker,
      ablate.judge ? undefined : judge.model
    );
    const runs = runsOf(events, options);
    const graphs = [...runs.values()].map((run) => orgGraph(run, view, policy));
    const groups = ablate.inference
      ? []
      : graphs.flatMap((graph) => candidateGroups(graph, options.groupFilter));
    const concurrency = options.concurrency ?? 8;
    const links = yield* cascade(groups, {
      weights,
      stacker,
      policy,
      judge: !ablate.judge,
      groupsPerCall: options.groupsPerCall ?? 1,
      batchMargin: options.batchMargin ?? 0.3,
      concurrency,
    });
    const decided = decidedActors(view);
    const identity =
      ablate.identity || ablate.judge
        ? { decisions: [], calls: [] }
        : yield* judgeIdentities(
            graphs.flatMap(({ run, trusted }) =>
              identityCases(
                run.orgId,
                run.state,
                trusted,
                (actor) =>
                  run.primaryActors.has(actor) &&
                  !decided.has(`${run.orgId}\n${actor}`)
              )
            ),
            policy.suggestAbove,
            concurrency
          );
    const chosen = links.decisions.filter((decision) => decision.chosen);
    const refuted = refutedKeys(links.decisions);
    const work = graphs.map((graph) => ({
      graph,
      state: workOf(graph, chosen, refuted),
    }));
    const lastSeq = (orgId: string) => runs.get(orgId)?.lastSeq ?? 0;
    const blocked = isBlocked(
      view,
      (orgId, ref) => runs.get(orgId)?.eventSubjects.get(ref) ?? ref
    );
    const rows = [
      ...graphs.flatMap(({ run }) => extractedRows(run, version)),
      ...chosen.map((d) => inferredRow(d, lastSeq(d.orgId), version)),
      ...identity.decisions
        .filter((d) => d.chosen)
        .map((d) => identityRow(d, lastSeq(d.orgId), version)),
      ...work.flatMap(({ graph: { run }, state }) => [
        ...state.items.flatMap((item) => workRows(item, run.lastSeq, version)),
        ...state.merged.map((merge) =>
          mergedRow(run.orgId, merge, run.lastSeq, version)
        ),
      ]),
    ].filter((row) => !blocked(row.assertion));
    const workItems = work.flatMap(({ state }) => state.items);
    const calls = [...links.calls, ...identity.calls];
    return {
      linkerVersion: version,
      rows,
      refuted: new Set([
        ...refuted,
        ...work.flatMap(({ state }) => state.stale),
      ]),
      assertions: rows.map((row) => row.assertion),
      workItems,
      alarms: {
        oversizedWorkItems: workItems.filter(
          (item) => item.anchors >= OVERSIZED_ANCHORS
        ).length,
        refusedMerges: work.reduce((sum, { state }) => sum + state.refused, 0),
      },
      decisions: links.decisions,
      identity: identity.decisions,
      groups: groups.length,
      calls,
      usage: {
        ...usageOf(calls),
        link: usageOf(links.calls),
        identity: usageOf(identity.calls),
      },
      runs,
    };
  }).pipe(Effect.withSpan("Linker.run"));

export type LinkerResult = Effect.Effect.Success<ReturnType<typeof runLinker>>;
