import { Effect, Option } from "effect";
import { type Group, groupsFor } from "./candidates";
import { type CallRecord, cascade, type Decision } from "./cascade";
import { extract, type OrgRun } from "./extract";
import type { OrgMember } from "./identity";
import { identityCases, judgeIdentities } from "./identity-suggest";
import { LinkJudge } from "./judge";
import type { LinkInput } from "./link-input";
import {
  clustersFrom,
  effectiveEdges,
  type KeyedEdge,
  workItemsFrom,
} from "./membership";
import { LinkPolicy, type LinkPolicyShape } from "./policy";
import type { LogRow } from "./revise";
import { extractedRows, identityRow, inferredRow, workRows } from "./rows";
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
  readonly concurrency?: number;
  readonly context?: Iterable<LinkInput>;
  readonly freeText?: "extract" | "mention";
  readonly groupFilter?: (group: Group) => boolean;
  readonly groupsPerCall?: number;
  readonly members: readonly OrgMember[];
  readonly prior?: ReadonlyMap<string, LogRow>;
  readonly stacker?: StackerWeights;
  readonly useEnvelopeRefs?: boolean;
  readonly weights?: ScorerWeights;
}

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

const usageOf = (calls: readonly CallRecord[]) => ({
  calls: calls.length,
  failed: calls.filter((call) => call.failure).length,
  inputTokens: calls.reduce((sum, call) => sum + call.inputTokens, 0),
  outputTokens: calls.reduce((sum, call) => sum + call.outputTokens, 0),
  costUsd: calls.reduce((sum, call) => sum + call.costUsd, 0),
  ms: calls.reduce((sum, call) => sum + call.ms, 0),
});

const acceptedEdges = (
  orgId: string,
  chosen: readonly Decision[],
  policy: LinkPolicyShape,
  version: string
) =>
  chosen
    .filter(
      (decision) =>
        decision.orgId === orgId &&
        Option.exists(policy.autoAcceptAbove, (bar) => decision.final >= bar)
    )
    .map((decision): KeyedEdge => {
      const { key, assertion } = inferredRow(decision, 0, version);
      return {
        from: decision.source,
        to: decision.target,
        rel: assertion.rel,
        key,
        tier: "inferred",
        confidence: assertion.confidence,
      };
    });

const refutedKeys = (decisions: readonly Decision[], version: string) =>
  new Set(
    decisions
      .filter(
        (decision) =>
          !decision.chosen &&
          (decision.stage === "accept" ||
            (decision.stage === "judged" && decision.judge !== undefined))
      )
      .map((decision) => inferredRow(decision, 0, version).key)
  );

export const linkerVersionOf = (
  weights: ScorerWeights,
  stacker: StackerWeights,
  judgeModel: string | undefined
) =>
  `linker@1/scorer@${weightsHash(weights, stacker)}/judge:${(judgeModel ?? "none").slice(0, 80)}`;

export const runLinker = (
  events: Iterable<LinkInput>,
  options: LinkerOptions
) =>
  Effect.gen(function* () {
    const policy = yield* LinkPolicy;
    const judge = yield* LinkJudge;
    const ablate = options.ablate ?? {};
    const prior = options.prior ?? new Map<string, LogRow>();
    const weights = options.weights ?? priorWeights;
    const stacker = options.stacker ?? priorStacker;
    const version = linkerVersionOf(
      weights,
      stacker,
      ablate.judge ? undefined : judge.model
    );
    const primary = new Set<LinkInput>();
    const tagged = function* () {
      for (const input of events) {
        primary.add(input);
        yield input;
      }
    };
    const runs = extract(
      options.context ? mergeBySeq(tagged(), options.context) : tagged(),
      {
        members: options.members,
        useEnvelopeRefs: options.useEnvelopeRefs ?? true,
        freeText: options.freeText ?? "mention",
        isPrimary: (input) => primary.has(input),
      }
    );
    const orgs = [...runs.values()];
    const subjectsOf = (run: OrgRun) => run.state.index.subjects.keys();
    const trusted = new Map(
      orgs.map((run) => [
        run.orgId,
        clustersFrom(subjectsOf(run), effectiveEdges(run, prior, [])),
      ])
    );
    const trustedOf = (run: OrgRun) =>
      trusted.get(run.orgId) ?? clustersFrom(subjectsOf(run), []);
    const groups = ablate.inference
      ? []
      : orgs.flatMap((run) =>
          groupsFor(
            run.orgId,
            run.state.index,
            trustedOf(run),
            run.requests
          ).filter(
            (group) =>
              run.primary.has(group.source.subject) &&
              (options.groupFilter?.(group) ?? true)
          )
        );
    const concurrency = options.concurrency ?? 8;
    const links = yield* cascade(groups, {
      weights,
      stacker,
      policy,
      judge: !ablate.judge,
      groupsPerCall: options.groupsPerCall ?? 1,
      concurrency,
    });
    const identity =
      ablate.identity || ablate.judge
        ? { decisions: [], calls: [] }
        : yield* judgeIdentities(
            orgs.flatMap((run) =>
              identityCases(run.orgId, run.state, trustedOf(run))
            ),
            policy.suggestAbove,
            concurrency
          );
    const lastSeq = (orgId: string) => runs.get(orgId)?.lastSeq ?? 0;
    const chosen = links.decisions.filter((decision) => decision.chosen);
    const workItems = orgs.flatMap((run) => {
      const index = run.state.index;
      return workItemsFrom(
        run.orgId,
        subjectsOf(run),
        effectiveEdges(
          run,
          prior,
          acceptedEdges(run.orgId, chosen, policy, version)
        ),
        (subject) =>
          index.subjects.get(subject)?.first ?? Number.MAX_SAFE_INTEGER
      );
    });
    const rows = [
      ...orgs.flatMap((run) => extractedRows(run, version)),
      ...chosen.map((decision) =>
        inferredRow(decision, lastSeq(decision.orgId), version)
      ),
      ...identity.decisions
        .filter((decision) => decision.chosen)
        .map((decision) =>
          identityRow(decision, lastSeq(decision.orgId), version)
        ),
      ...workItems.flatMap((item) =>
        workRows(item, lastSeq(item.orgId), version)
      ),
    ];
    const calls = [...links.calls, ...identity.calls];
    return {
      linkerVersion: version,
      rows,
      refuted: refutedKeys(links.decisions, version),
      assertions: rows.map((row) => row.assertion),
      workItems,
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
