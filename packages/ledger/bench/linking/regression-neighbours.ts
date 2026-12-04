import { candidateOf, type Source } from "../../src/links/blocking";
import type { Group } from "../../src/links/candidates";
import type { OrgGraph } from "../../src/links/org-graph";
import type { SubjectInfo } from "../../src/links/org-index";
import type { Vectors } from "../../src/links/semantic";

const MAX_NEIGHBOURS = 4;

export const addRegressionNeighbours = (
  graph: OrgGraph,
  groups: Group[],
  window: number,
  vectors: Vectors | undefined
): Group[] => {
  const { run, trusted } = graph;
  const { index } = run.state;
  const merges = [...index.subjects.values()].filter(
    ({ kind, mergedAt }) => kind === "pr" && mergedAt !== undefined
  );
  const deploys = graph.effective([]).shared.flatMap(({ from, to, rel }) => {
    const deploy = index.subjects.get(from);
    const pull = index.subjects.get(to);
    return rel === "ships" &&
      deploy?.kind === "deploy" &&
      pull?.kind === "pr" &&
      pull.mergedAt !== undefined &&
      pull.mergedAt <= deploy.first
      ? [{ pull, at: deploy.first }]
      : [];
  });
  const threadPrs = new Map(
    groups.flatMap((group, i) =>
      group.source.kind === "thread" && group.kind === "pr"
        ? [[group.source.subject, i] as const]
        : []
    )
  );
  const result = [...groups];
  for (const thread of index.threads.values()) {
    if (!run.primary.has(thread.root)) {
      continue;
    }
    const position = threadPrs.get(thread.root);
    const base = position === undefined ? undefined : groups[position];
    const source: Source = base?.source ?? {
      ...thread,
      subject: thread.root,
      kind: "thread",
    };
    const inWindow = (at: number) =>
      at <= source.first && at >= source.first - window;
    const linked = new Map<string, SubjectInfo>();
    const recentDeploys = deploys
      .filter(({ at }) => inWindow(at))
      .sort(
        (a, b) => b.at - a.at || a.pull.subject.localeCompare(b.pull.subject)
      );
    const recentMerges = merges
      .filter(({ mergedAt }) => mergedAt !== undefined && inWindow(mergedAt))
      .sort(
        (a, b) =>
          (b.mergedAt ?? 0) - (a.mergedAt ?? 0) ||
          a.subject.localeCompare(b.subject)
      );
    for (const pull of [
      ...recentDeploys.map(({ pull }) => pull),
      ...recentMerges,
    ]) {
      if (
        !trusted.isApart(source.subject, pull.subject) &&
        trusted.find(source.subject) !== trusted.find(pull.subject)
      ) {
        linked.set(pull.subject, pull);
      }
    }
    const taken = new Set(base?.candidates.map(({ target }) => target.subject));
    const extra = [...linked.values()]
      .filter(({ subject }) => !taken.has(subject))
      .slice(0, MAX_NEIGHBOURS)
      .map((pull) =>
        candidateOf(index, source, pull, undefined, "lexical", vectors)
      );
    if (extra.length > 0) {
      const group = {
        orgId: run.orgId,
        kind: "pr" as const,
        source,
        multi: base?.multi ?? false,
        candidates: [...(base?.candidates ?? []), ...extra],
      };
      if (position === undefined) {
        result.push(group);
      } else {
        result[position] = group;
      }
    }
  }
  return result;
};
