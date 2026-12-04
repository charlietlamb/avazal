import {
  blocking,
  byPeople,
  type Candidate,
  candidateOf,
  lexical,
  type Source,
  stronger,
  type TargetKind,
} from "./blocking";
import type { Clusters } from "./clusters";
import type { OrgIndex, SubjectInfo } from "./org-index";
import type { MentionSignal, ScoreRequest } from "./proposal";
import { isAnchor, type SubjectKind, subjectKind } from "./subject-kind";

export type { Candidate, TargetKind } from "./blocking";

export interface Group {
  readonly candidates: readonly Candidate[];
  readonly kind: TargetKind;
  readonly multi: boolean;
  readonly orgId: string;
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
  multi: boolean
): Group | undefined => {
  const mentions = mentionsOf(index, kind, requests);
  const lexicalHits = lexical(index, source, kind)
    .map((target) =>
      candidateOf(
        index,
        source,
        target,
        mentions.get(target.subject),
        "lexical"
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
        "mention"
      )
    );
  for (const c of mentioned) {
    seen.add(c.target.subject);
  }
  const nearby = byPeople(index, source, kind, seen).map((target) =>
    candidateOf(index, source, target, undefined, "people")
  );
  const candidates = [...lexicalHits, ...mentioned, ...nearby];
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

export const groupsFor = (
  orgId: string,
  index: OrgIndex,
  clusters: Clusters,
  requests: ReadonlyMap<string, readonly ScoreRequest[]>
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
        push(groupFor(orgId, index, source, kind, asked, multi));
      }
    }
  }
  for (const info of index.subjects.values()) {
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
        mentionsSeveral(clusters, index, asked)
      )
    );
  }
  return groups;
};
