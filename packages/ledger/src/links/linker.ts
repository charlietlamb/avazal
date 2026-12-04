import { Effect, Option } from "effect";
import { type Group, groupsFor } from "./candidates";
import { type CallRecord, cascade, type Decision } from "./cascade";
import type { Edge } from "./clusters";
import { clustersOf, extract, type OrgRun } from "./extract";
import type { OrgMember } from "./identity";
import {
  type IdentityDecision,
  identityCases,
  judgeIdentities,
} from "./identity-suggest";
import { LinkJudge } from "./judge";
import { type LinkAssertion, linkKey } from "./link";
import type { LinkInput } from "./link-input";
import { LinkPolicy, type LinkPolicyShape, priorOf } from "./policy";
import {
  priorStacker,
  priorWeights,
  type ScorerWeights,
  type StackerWeights,
  weightsHash,
} from "./scorer";
import { type WorkItem, workItemsOf } from "./work-items";

export interface LinkerOptions {
  readonly ablate?: {
    readonly judge?: boolean;
    readonly inference?: boolean;
    readonly identity?: boolean;
  };
  readonly concurrency?: number;
  readonly context?: Iterable<LinkInput>;
  readonly freeText?: "extract" | "mention";
  readonly groupFilter?: (group: Group) => boolean;
  readonly groupsPerCall?: number;
  readonly members: readonly OrgMember[];
  readonly stacker?: StackerWeights;
  readonly useEnvelopeRefs?: boolean;
  readonly weights?: ScorerWeights;
}

export interface LinkRow {
  readonly afterSeq: number;
  readonly assertion: LinkAssertion;
  readonly key: string;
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

const extractedRows = (run: OrgRun, version: string): LinkRow[] => {
  const rows = new Map<string, LinkRow>();
  for (const { proposal, seq } of run.produced) {
    const assertion: LinkAssertion = {
      op: "assert",
      from:
        proposal.rel === "same_person" ? proposal.fromSubject : proposal.from,
      to: proposal.to,
      rel: proposal.rel,
      tier: "extracted",
      confidence: priorOf(proposal.method, proposal.rel),
      method: proposal.method,
      linkerVersion: version,
      evidence: [proposal.evidence],
    };
    const key = linkKey(assertion);
    if (!rows.has(key)) {
      rows.set(key, { key, afterSeq: seq, assertion });
    }
  }
  return [...rows.values()];
};

const inferredRow = (
  decision: Decision,
  afterSeq: number,
  version: string
): LinkRow => {
  const assertion: LinkAssertion = {
    op: "assert",
    from: decision.source,
    to: decision.target,
    rel: decision.sourceKind === "thread" ? "discusses" : "implements",
    tier: "inferred",
    confidence: Math.round(decision.final * 1000) / 1000,
    method: decision.judge === undefined ? "score" : "judge",
    linkerVersion: version,
    evidence: [
      {
        features: decision.features,
        ...(decision.judge === undefined
          ? {}
          : {
              judge: {
                model: decision.judgeModel ?? "unknown",
                answer: decision.judge,
              },
            }),
      },
    ],
  };
  return { key: linkKey(assertion), afterSeq, assertion };
};

const identityRow = (
  decision: IdentityDecision,
  afterSeq: number,
  version: string
): LinkRow => {
  const assertion: LinkAssertion = {
    op: "assert",
    from: decision.actor,
    to: decision.personId,
    rel: "same_person",
    tier: "inferred",
    confidence: Math.round(decision.p * 1000) / 1000,
    method: "judge",
    linkerVersion: version,
    evidence: [],
  };
  return { key: linkKey(assertion), afterSeq, assertion };
};

const autoAccepted = (policy: LinkPolicyShape, decision: Decision) =>
  decision.chosen &&
  Option.exists(policy.autoAcceptAbove, (bar) => decision.final >= bar);

const workRows = (
  item: WorkItem,
  afterSeq: number,
  version: string
): LinkRow[] =>
  item.subjects.map((subject) => {
    const assertion: LinkAssertion = {
      op: "assert",
      from: subject,
      to: `work:${item.id}`,
      rel: "part_of",
      tier: "extracted",
      confidence: 1,
      method: "work-cluster",
      linkerVersion: version,
      evidence: [],
    };
    return { key: linkKey(assertion), afterSeq, assertion };
  });

const usageOf = (calls: readonly CallRecord[]) => ({
  calls: calls.length,
  failed: calls.filter((call) => call.failure).length,
  inputTokens: calls.reduce((sum, call) => sum + call.inputTokens, 0),
  outputTokens: calls.reduce((sum, call) => sum + call.outputTokens, 0),
  costUsd: calls.reduce((sum, call) => sum + call.costUsd, 0),
  ms: calls.reduce((sum, call) => sum + call.ms, 0),
});

export const runLinker = (
  events: Iterable<LinkInput>,
  options: LinkerOptions
) =>
  Effect.gen(function* () {
    const policy = yield* LinkPolicy;
    const judge = yield* LinkJudge;
    const ablate = options.ablate ?? {};
    const weights = options.weights ?? priorWeights;
    const stacker = options.stacker ?? priorStacker;
    const version = `linker@1/scorer@${weightsHash(weights, stacker)}/judge:${ablate.judge === false ? "none" : judge.model}`;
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
        freeText: options.freeText ?? "extract",
        isPrimary: (input) => primary.has(input),
      }
    );
    const orgs = [...runs.values()];
    const clusters = new Map(orgs.map((run) => [run.orgId, clustersOf(run)]));
    const groups = ablate.inference
      ? []
      : orgs.flatMap((run) =>
          groupsFor(
            run.orgId,
            run.state.index,
            clusters.get(run.orgId) ?? clustersOf(run),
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
      judge: ablate.judge !== false,
      groupsPerCall: options.groupsPerCall ?? 1,
      concurrency,
    });
    const identity =
      ablate.identity || ablate.judge === false
        ? { decisions: [], calls: [] }
        : yield* judgeIdentities(
            orgs.flatMap((run) =>
              identityCases(
                run.orgId,
                run.state,
                clusters.get(run.orgId) ?? clustersOf(run)
              )
            ),
            policy.suggestAbove,
            concurrency
          );
    const lastSeq = new Map(orgs.map((run) => [run.orgId, run.lastSeq]));
    const chosen = links.decisions.filter((decision) => decision.chosen);
    const workItems = orgs.flatMap((run) => {
      const accepted: Edge[] = chosen
        .filter(
          (decision) =>
            decision.orgId === run.orgId && autoAccepted(policy, decision)
        )
        .map((decision) => ({
          from: decision.source,
          to: decision.target,
          rel: "discusses",
        }));
      const index = run.state.index;
      return workItemsOf(
        run.orgId,
        accepted.length > 0
          ? clustersOf(run, accepted)
          : (clusters.get(run.orgId) ?? clustersOf(run)),
        (subject) =>
          index.subjects.get(subject)?.first ?? Number.MAX_SAFE_INTEGER
      );
    });
    const rows = [
      ...orgs.flatMap((run) => extractedRows(run, version)),
      ...chosen.map((decision) =>
        inferredRow(decision, lastSeq.get(decision.orgId) ?? 0, version)
      ),
      ...identity.decisions
        .filter((decision) => decision.chosen)
        .map((decision) =>
          identityRow(decision, lastSeq.get(decision.orgId) ?? 0, version)
        ),
      ...workItems.flatMap((item) =>
        workRows(item, lastSeq.get(item.orgId) ?? 0, version)
      ),
    ];
    const calls = [...links.calls, ...identity.calls];
    return {
      linkerVersion: version,
      rows,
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
