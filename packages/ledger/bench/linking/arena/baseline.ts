import { Effect } from "effect";
import {
  type Candidate,
  candidateOf,
  type Source,
} from "../../../src/links/blocking";
import { pullSource } from "../../../src/links/candidate-group";
import type { Group } from "../../../src/links/candidates";
import { cascade, type Decision } from "../../../src/links/cascade";
import { LinkJudge } from "../../../src/links/judge";
import type { LinkInput } from "../../../src/links/link-input";
import { runsOf } from "../../../src/links/linker-runs";
import { candidateGroups } from "../../../src/links/linker-steps";
import { orgGraph } from "../../../src/links/org-graph";
import { defaultPolicy, LinkPolicy } from "../../../src/links/policy";
import { priorStacker, priorWeights } from "../../../src/links/scorer";
import { embedTexts, semanticTexts } from "../../../src/links/semantic";
import { threadRootOf } from "../../../src/links/structural";
import { decisionClass } from "../classes";
import frozen from "../results/frozen-confirm.json";
import { variantNamed } from "../variants";
import type {
  AsOfView,
  JevClient,
  LinkApproach,
  LinkDecision,
} from "./contract";

const bars: Readonly<
  Record<string, { readonly retrieval: number; readonly judge: number }>
> = Object.fromEntries(
  Object.entries(frozen.classes).map(([cls, { twoKey }]) => [cls, twoKey])
);
const variant = variantNamed(frozen.variant);
const policy = { ...defaultPolicy, ...variant.policy };

const twoKeyAccepts = (decision: Decision) => {
  const bar = bars[decisionClass(decision)];
  return (
    bar !== undefined &&
    !decision.unembedded &&
    decision.judge !== undefined &&
    decision.feature >= bar.retrieval &&
    decision.judge >= bar.judge
  );
};

const toLinkDecisions = (decisions: readonly Decision[]): LinkDecision[] =>
  decisions
    .filter(({ chosen }) => chosen)
    .map((decision) => ({
      level: "exact",
      target: decision.target,
      relation: decision.rel,
      confidence: decision.final,
      evidence: [
        `stage:${decision.stage}`,
        `two-key:${twoKeyAccepts(decision) ? "pass" : "fail"}`,
      ],
    }));

const focalGroups = (focal: LinkInput, view: AsOfView) =>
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

const judged = (groups: readonly Group[], jev: JevClient) =>
  cascade(groups, {
    weights: priorWeights,
    stacker: variant.linker.stacker ?? priorStacker,
    policy,
    judge: true,
    groupsPerCall: 1,
    shape: variant.linker.judgeShape,
    batchMargin: 0.3,
    concurrency: 8,
  }).pipe(
    Effect.map(({ decisions }) => toLinkDecisions(decisions)),
    Effect.provideService(LinkJudge, jev),
    Effect.provideService(LinkPolicy, policy)
  );

export const baselineDecisions = (
  focal: LinkInput,
  view: AsOfView,
  jev: JevClient,
  shortlist?: readonly string[]
) =>
  focalGroups(focal, view).pipe(
    Effect.flatMap(({ groups, source, vectors, run }) => {
      if (!(shortlist && source && run)) {
        return judged(groups, jev);
      }
      const { index } = run.state;
      const known = new Map(
        groups.flatMap(({ candidates }) =>
          candidates.map((candidate) => [candidate.target.subject, candidate])
        )
      );
      const candidates = shortlist.flatMap((subject): Candidate[] => {
        const target = index.subjects.get(subject);
        if (!(target && subject !== source.subject)) {
          return [];
        }
        return [
          known.get(subject) ??
            candidateOf(index, source, target, undefined, "semantic", vectors),
        ];
      });
      const replaced = (["pr", "ticket"] as const).flatMap((kind): Group[] => {
        const ofKind = candidates.filter(({ target }) => target.kind === kind);
        return ofKind.length
          ? [
              {
                orgId: view.orgId,
                source,
                kind,
                candidates: ofKind,
                multi: groups.some(
                  (group) => group.kind === kind && group.multi
                ),
              },
            ]
          : [];
      });
      return judged(replaced, jev);
    }),
    Effect.withSpan("Arena.baseline")
  );

export const baseline: LinkApproach = {
  name: "baseline",
  version: `${frozen.variant}@${frozen.judge}`,
  decide: (focal, view, jev) => baselineDecisions(focal, view, jev),
};
