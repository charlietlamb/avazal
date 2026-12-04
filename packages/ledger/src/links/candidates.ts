import {
  blocking,
  byPeople,
  type Candidate,
  candidateOf,
  lexical,
  type Source,
  semantic,
  stronger,
  type TargetKind,
} from "./blocking";
import type { Clusters } from "./clusters";
import type { Related } from "./context";
import type { OrgIndex, SubjectInfo } from "./org-index";
import type { MentionSignal, ScoreRequest } from "./proposal";
import type { Vectors } from "./semantic";
import { isAnchor, type SubjectKind, subjectKind } from "./subject-kind";
import { tokens } from "./text-tokens";

export type { Candidate, TargetKind } from "./blocking";

export interface Group {
  readonly candidates: readonly Candidate[];
  readonly kind: TargetKind;
  readonly multi: boolean;
  readonly orgId: string;
  readonly related?: Related;
  readonly source: Source;
}

const mentionsOf = (
  index: OrgIndex,
  kind: TargetKind,
  requests: readonly ScoreRequest[]
) => {
  const mentions = new Map<string, MentionSignal | undefined>();
  for (const request of requests) {
    const target = index.subjects.get(request.target);
    if (target?.kind === kind && request.mention) {
      mentions.set(
        request.target,
        stronger(mentions.get(request.target), request.mention)
      );
    }
  }
  return mentions;
};

const groupFor = (
  orgId: string,
  index: OrgIndex,
  source: Source,
  kind: TargetKind,
  requests: readonly ScoreRequest[],
  multi: boolean,
  vectors: Vectors | undefined
): Group | undefined => {
  const mentions = mentionsOf(index, kind, requests);
  const lexicalHits = lexical(index, source, kind)
    .map((target) =>
      candidateOf(
        index,
        source,
        target,
        mentions.get(target.subject),
        "lexical",
        vectors
      )
    )
    .filter(
      (c) => (c.titleCover + c.bodyCover) / 2 >= blocking.minCover || c.mention
    )
    .sort((a, b) => b.titleCover + b.bodyCover - (a.titleCover + a.bodyCover))
    .slice(0, blocking.maxCandidates);
  const seen = new Set(lexicalHits.map((c) => c.target.subject));
  const mentioned = [...mentions.entries()]
    .filter(([subject]) => !seen.has(subject))
    .map(([subject, mention]) =>
      candidateOf(
        index,
        source,
        index.subjects.get(subject) as SubjectInfo,
        mention,
        "mention",
        vectors
      )
    );
  for (const c of mentioned) {
    seen.add(c.target.subject);
  }
  const close = semantic(index, source, kind, vectors, seen).map((target) =>
    candidateOf(index, source, target, undefined, "semantic", vectors)
  );
  for (const c of close) {
    seen.add(c.target.subject);
  }
  const nearby = byPeople(index, source, kind, seen).map((target) =>
    candidateOf(index, source, target, undefined, "people", vectors)
  );
  const candidates = [...lexicalHits, ...mentioned, ...close, ...nearby];
  return candidates.length > 0
    ? { orgId, source, kind, candidates, multi }
    : undefined;
};

const missing = (
  kinds: ReadonlySet<SubjectKind> | undefined,
  kind: TargetKind
) => !kinds?.has(kind);

const mentionsSeveral = (
  clusters: Clusters,
  index: OrgIndex,
  requests: readonly ScoreRequest[]
) => {
  const roots = new Set<string>();
  for (const request of requests) {
    const { mention } = request;
    if (
      mention &&
      mention.kind !== "pr-number" &&
      !mention.hedged &&
      mention.ambiguity === 1 &&
      isAnchor(index.subjects.get(request.target)?.kind ?? "other")
    ) {
      roots.add(clusters.find(request.target));
    }
  }
  return roots.size >= 2;
};

const pullSource = (info: SubjectInfo): Source => ({
  subject: info.subject,
  kind: "pr",
  text: `${info.title}\n${info.body}`,
  terms: new Set(info.terms),
  people: info.people,
  author: info.author,
  first: info.first,
  last: info.last,
});

const deploySource = (info: SubjectInfo): Source => ({
  ...pullSource(info),
  kind: "deploy",
});

const deploymentPath = /deployments\/[^/]+$/u;

const shippedBy = (deploy: SubjectInfo) => {
  const repo = deploy.subject.replace(deploymentPath, "pull/");
  return (target: SubjectInfo) =>
    target.kind !== "pr" ||
    (target.subject.startsWith(repo) &&
      target.terminalAt !== undefined &&
      target.terminalAt <= deploy.first);
};

const manifestGroups = (
  orgId: string,
  index: OrgIndex,
  info: SubjectInfo,
  kind: TargetKind,
  requests: readonly ScoreRequest[],
  vectors: Vectors | undefined
): Group[] => {
  const source = deploySource(info);
  const shipped = shippedBy(info);
  const mentions = mentionsOf(index, kind, requests);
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
    ...[...mentions.entries()].flatMap(([subject, mention]) =>
      group([
        candidateOf(
          index,
          source,
          index.subjects.get(subject) as SubjectInfo,
          mention,
          "mention",
          vectors
        ),
      ])
    ),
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

export const groupsFor = (
  orgId: string,
  index: OrgIndex,
  clusters: Clusters,
  requests: ReadonlyMap<string, readonly ScoreRequest[]>,
  vectors?: Vectors
): Group[] => {
  const kinds = clusters.kinds();
  const kindsOf = (subject: string) =>
    kinds.get(clusters.find(subject)) ?? new Set([subjectKind(subject)]);
  const groups: Group[] = [];
  const push = (group: Group | undefined) => {
    if (group) {
      groups.push(group);
    }
  };
  for (const thread of index.threads.values()) {
    const has = kindsOf(thread.root);
    const asked = requests.get(thread.root) ?? [];
    const multi = mentionsSeveral(clusters, index, asked);
    const source: Source = {
      subject: thread.root,
      kind: "thread",
      text: thread.text,
      terms: thread.terms,
      people: thread.people,
      author: thread.author,
      first: thread.first,
      last: thread.last,
    };
    for (const kind of ["pr", "ticket"] as const) {
      if (multi || missing(has, kind)) {
        push(groupFor(orgId, index, source, kind, asked, multi, vectors));
      }
    }
  }
  for (const info of index.subjects.values()) {
    if (info.kind === "deploy") {
      for (const kind of ["pr", "ticket"] as const) {
        groups.push(
          ...manifestGroups(
            orgId,
            index,
            info,
            kind,
            requests.get(info.subject) ?? [],
            vectors
          )
        );
      }
      continue;
    }
    if (info.kind !== "pr" || !missing(kindsOf(info.subject), "ticket")) {
      continue;
    }
    const asked = requests.get(info.subject) ?? [];
    push(
      groupFor(
        orgId,
        index,
        pullSource(info),
        "ticket",
        asked,
        mentionsSeveral(clusters, index, asked),
        vectors
      )
    );
  }
  return groups;
};
