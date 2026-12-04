import { Effect } from "effect";
import {
  type Candidate,
  candidateOf,
  type Source,
} from "../../../src/links/blocking";
import { pullSource } from "../../../src/links/candidate-group";
import type { Group } from "../../../src/links/candidates";
import { cascade, type Decision } from "../../../src/links/cascade";
import { JudgeError, LinkJudge } from "../../../src/links/judge";
import type { LinkInput } from "../../../src/links/link-input";
import { runsOf } from "../../../src/links/linker-runs";
import { candidateGroups } from "../../../src/links/linker-steps";
import { orgGraph } from "../../../src/links/org-graph";
import { defaultPolicy, LinkPolicy } from "../../../src/links/policy";
import { priorStacker, priorWeights } from "../../../src/links/scorer";
import { embedTexts, semanticTexts } from "../../../src/links/semantic";
import { threadRootOf } from "../../../src/links/structural";
import { decisionClass } from "../decision-class";
import { variantNamed } from "../variants";
import type {
  AsOfView,
  JevClient,
  LinkApproach,
  LinkDecision,
} from "./contract";
import { ARENA_JUDGE } from "./jev";

type Bars = Readonly<
  Record<string, { readonly retrieval: number; readonly judge: number }>
>;

interface Setup {
  readonly bars?: Bars;
  readonly variant: string;
}

let frozen: Promise<Setup> | undefined;
const frozenSetup = Effect.promise(() => {
  frozen ??= import("../results/frozen-confirm.json").then(
    ({ default: config }) => ({
      variant: config.variant,
      bars: Object.fromEntries(
        Object.entries(config.classes).map(([cls, { twoKey }]) => [cls, twoKey])
      ),
    })
  );
  return frozen;
});

const twoKey = (bars: Bars, decision: Decision) => {
  const bar = bars[decisionClass(decision)];
  return bar !== undefined &&
    !decision.unembedded &&
    decision.judge !== undefined &&
    decision.feature >= bar.retrieval &&
    decision.judge >= bar.judge
    ? "pass"
    : "fail";
};

const toLinkDecisions = (
  decisions: readonly Decision[],
  bars: Bars | undefined
): LinkDecision[] =>
  decisions
    .filter(({ chosen }) => chosen)
    .map((decision) => ({
      level: "exact",
      target: decision.target,
      relation: decision.rel,
      confidence: decision.final,
      evidence: [
        `stage:${decision.stage}`,
        ...(bars ? [`two-key:${twoKey(bars, decision)}`] : []),
      ],
    }));

export const baselineGroups = (focal: LinkInput, view: AsOfView) =>
  Effect.gen(function* () {
    const root = threadRootOf(focal);
    const run = runsOf(view.events, { members: view.members }).get(view.orgId);
    if (!run) {
      return { groups: [], source: undefined, vectors: undefined, run };
    }
    const graph = orgGraph(run, new Map());
    const vectors = yield* embedTexts(semanticTexts(run.state.index));
    const groups = candidateGroups(graph, undefined, vectors, false).filter(
      ({ source }) => source.subject === root
    );
    const { index } = run.state;
    const thread = index.threads.get(root);
    const pull = index.subjects.get(root);
    const source: Source | undefined =
      groups[0]?.source ??
      (thread
        ? {
            subject: root,
            kind: "thread",
            text: thread.text,
            terms: thread.terms,
            people: thread.people,
            author: thread.author,
            first: thread.first,
            last: thread.last,
          }
        : pull && pullSource(pull));
    return { groups, source, vectors, run };
  });

const judged = (groups: readonly Group[], jev: JevClient, setup: Setup) => {
  const variant = variantNamed(setup.variant);
  const policy = { ...defaultPolicy, ...variant.policy };
  return cascade(groups, {
    weights: priorWeights,
    stacker: variant.linker.stacker ?? priorStacker,
    policy,
    judge: true,
    groupsPerCall: 1,
    shape: variant.linker.judgeShape,
    batchMargin: 0.3,
    concurrency: 8,
  }).pipe(
    Effect.flatMap(({ decisions, calls }) => {
      const failed = calls.filter(({ failure }) => failure !== undefined);
      return failed.length
        ? new JudgeError({
            reason: `${failed.length} judge calls failed: ${failed[0]?.failure}`,
          })
        : Effect.succeed(toLinkDecisions(decisions, setup.bars));
    }),
    Effect.provideService(LinkJudge, jev),
    Effect.provideService(LinkPolicy, policy)
  );
};

const replaceGroups = (
  view: AsOfView,
  {
    groups,
    source,
    vectors,
    run,
  }: Effect.Effect.Success<ReturnType<typeof baselineGroups>>,
  shortlist: readonly string[]
): Group[] => {
  if (!(source && run)) {
    return [];
  }
  const { index } = run.state;
  const known = new Map(
    groups.flatMap(({ candidates }) =>
      candidates.map((candidate) => [candidate.target.subject, candidate])
    )
  );
  const candidates = shortlist.flatMap((subject): Candidate[] => {
    const target = index.subjects.get(subject);
    return target && subject !== source.subject
      ? [
          known.get(subject) ??
            candidateOf(index, source, target, undefined, "semantic", vectors),
        ]
      : [];
  });
  return (["pr", "ticket"] as const).flatMap((kind): Group[] => {
    const ofKind = candidates.filter(({ target }) => target.kind === kind);
    return ofKind.length
      ? [
          {
            orgId: view.orgId,
            source,
            kind,
            candidates: ofKind,
            multi: groups.some((group) => group.kind === kind && group.multi),
          },
        ]
      : [];
  });
};

export const baselineDecisions = (
  focal: LinkInput,
  view: AsOfView,
  jev: JevClient,
  shortlist?: readonly string[],
  variant?: string
) =>
  Effect.gen(function* () {
    const setup = variant ? { variant } : yield* frozenSetup;
    const found = yield* baselineGroups(focal, view);
    return yield* judged(
      shortlist ? replaceGroups(view, found, shortlist) : found.groups,
      jev,
      setup
    );
  }).pipe(Effect.withSpan("Arena.baseline"));

const named = (variant: string): LinkApproach => ({
  name: `baseline-${variant}`,
  version: `${variant}@${ARENA_JUDGE}`,
  decide: (focal, view, jev) =>
    baselineDecisions(focal, view, jev, undefined, variant),
});

export default {
  name: "baseline",
  version: `frozen-confirm@${ARENA_JUDGE}`,
  decide: (focal, view, jev) => baselineDecisions(focal, view, jev),
} satisfies LinkApproach;

export const variants: Readonly<Record<string, LinkApproach>> = {
  frozen: named("semantic+manifest+judgeall"),
  "no-judgeall": named("semantic+manifest"),
  rich: named("semantic+manifest+judgeall+rich"),
  choice: named("semantic+manifest+judgeall+choice"),
  choice1: named("semantic+manifest+judgeall+choice1"),
  scope: named("semantic+manifest+judgeall+scope"),
};
