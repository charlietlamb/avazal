import {
  blocking,
  type Candidate,
  candidateOf,
  lexical,
  type TargetKind,
} from "./blocking";
import {
  type Group,
  mentioned,
  mentionsOf,
  pullSource,
} from "./candidate-group";
import type { OrgIndex, SubjectInfo } from "./org-index";
import type { ScoreRequest } from "./proposal";
import type { Vectors } from "./semantic";
import { tokens } from "./text-tokens";

const deploymentPath = /deployments\/[^/]+$/u;

const shippedBy = (deploy: SubjectInfo) => {
  const repo = deploy.subject.replace(deploymentPath, "pull/");
  return (target: SubjectInfo) =>
    target.kind !== "pr" ||
    (target.subject.startsWith(repo) &&
      target.mergedAt !== undefined &&
      target.mergedAt <= deploy.first);
};

export const manifestGroups = (
  orgId: string,
  index: OrgIndex,
  info: SubjectInfo,
  kind: TargetKind,
  requests: readonly ScoreRequest[],
  vectors: Vectors | undefined
): Group[] => {
  const source = { ...pullSource(info), kind: "deploy" as const };
  const shipped = shippedBy(info);
  const seen = new Set<string>();
  const group = (candidates: readonly Candidate[]) => {
    const fresh = candidates.filter((c) => !seen.has(c.target.subject));
    for (const c of fresh) {
      seen.add(c.target.subject);
    }
    return fresh.length > 0
      ? [{ orgId, source, kind, candidates: fresh, multi: false }]
      : [];
  };
  const lines = info.body
    .split("\n")
    .map((line) => ({ ...source, text: line, terms: new Set(tokens(line)) }))
    .filter((line) => line.terms.size >= 2);
  return [
    ...mentioned(index, source, mentionsOf(index, kind, requests), vectors)
      .map((candidate) => [candidate])
      .flatMap(group),
    ...lines.flatMap((line) =>
      group(
        lexical(index, line, kind)
          .filter(shipped)
          .map((target) =>
            candidateOf(index, line, target, undefined, "lexical", vectors)
          )
          .filter((c) => c.titleCover >= blocking.manifestCover)
          .sort((a, b) => b.titleCover - a.titleCover)
          .slice(0, blocking.manifestCandidates)
      )
    ),
  ];
};
