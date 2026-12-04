import { groupsFor } from "./candidates";
import type { CallRecord, Decision } from "./cascade";
import { relatedOf } from "./context";
import { type JudgeShape, shapeVersion } from "./link-prompt";
import type { LinkerOptions } from "./linker-runs";
import {
  inferredEdge,
  type OrgGraph,
  type View,
  type workOf,
} from "./org-graph";
import { isBlocked, viewKey } from "./revise";
import {
  extractedRows,
  identityRow,
  inferredRow,
  mergedRow,
  workRows,
} from "./rows";
import { type ScorerWeights, type StackerWeights, weightsHash } from "./scorer";
import type { Vectors } from "./semantic";

export const usageOf = (calls: readonly CallRecord[]) => ({
  calls: calls.length,
  cached: calls.filter((call) => call.cached).length,
  failed: calls.filter((call) => call.failure).length,
  inputTokens: calls.reduce((sum, call) => sum + call.inputTokens, 0),
  outputTokens: calls.reduce((sum, call) => sum + call.outputTokens, 0),
  costUsd: calls.reduce((sum, call) => sum + call.costUsd, 0),
  ms: calls.reduce((sum, call) => sum + call.ms, 0),
});

export const refutedKeys = (decisions: readonly Decision[]) =>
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

export const candidateGroups = (
  { run, trusted }: OrgGraph,
  filter: LinkerOptions["groupFilter"],
  vectors: Vectors | undefined,
  rich: boolean
) => {
  const related = rich ? relatedOf(run.state.index, trusted) : undefined;
  return groupsFor(
    run.orgId,
    run.state.index,
    trusted,
    run.requests,
    vectors
  ).flatMap((group) => {
    const source = group.source.subject;
    const candidates = group.candidates.filter(
      (candidate) => !trusted.isApart(source, candidate.target.subject)
    );
    return run.primary.has(source) &&
      candidates.length > 0 &&
      (filter?.(group) ?? true)
      ? [{ ...group, candidates, related }]
      : [];
  });
};

export const linkerVersionOf = (
  weights: ScorerWeights,
  stacker: StackerWeights,
  judgeModel: string | undefined,
  shape: JudgeShape = { context: "lean", question: "pairwise" }
) =>
  `linker@2/scorer@${weightsHash(weights, stacker)}/${shapeVersion(shape)}/judge:${(judgeModel ?? "none").slice(0, 60)}`;

export interface RowParts {
  readonly chosen: readonly Decision[];
  readonly graphs: readonly OrgGraph[];
  readonly identity: readonly Parameters<typeof identityRow>[0][];
  readonly version: string;
  readonly view: View;
  readonly work: readonly {
    readonly graph: OrgGraph;
    readonly state: ReturnType<typeof workOf>;
  }[];
}

export const rowsOf = ({
  chosen,
  graphs,
  identity,
  version,
  view,
  work,
}: RowParts) => {
  const runs = new Map(graphs.map(({ run }) => [run.orgId, run]));
  const lastSeq = (orgId: string) => runs.get(orgId)?.lastSeq ?? 0;
  const blocked = isBlocked(
    view,
    (orgId, ref) => runs.get(orgId)?.eventSubjects.get(ref) ?? ref
  );
  return [
    ...graphs.flatMap(({ run }) => extractedRows(run, version)),
    ...chosen.map((d) => inferredRow(d, lastSeq(d.orgId), version)),
    ...identity
      .filter((d) => d.chosen)
      .map((d) => identityRow(d, lastSeq(d.orgId), version)),
    ...work.flatMap(({ graph: { run }, state }) => [
      ...state.items.flatMap((item) => workRows(item, run.lastSeq, version)),
      ...state.merged.map((merge) =>
        mergedRow(run.orgId, merge, run.lastSeq, version)
      ),
    ]),
  ].filter((row) => !blocked(row.assertion));
};
