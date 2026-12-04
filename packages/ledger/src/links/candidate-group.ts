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
import type { Related } from "./context";
import type { OrgIndex, SubjectInfo } from "./org-index";
import type { MentionSignal, ScoreRequest } from "./proposal";
import type { Vectors } from "./semantic";

export interface Group {
  readonly candidates: readonly Candidate[];
  readonly kind: TargetKind;
  readonly multi: boolean;
  readonly orgId: string;
  readonly related?: Related;
  readonly source: Source;
}

export const mentionsOf = (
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

export const mentioned = (
  index: OrgIndex,
  source: Source,
  mentions: ReadonlyMap<string, MentionSignal | undefined>,
  vectors: Vectors | undefined,
  skip: ReadonlySet<string> = new Set()
) =>
  [...mentions].flatMap(([subject, mention]) => {
    const target = index.subjects.get(subject);
    return target && !skip.has(subject)
      ? [candidateOf(index, source, target, mention, "mention", vectors)]
      : [];
  });

export const groupFor = (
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
  const named = mentioned(index, source, mentions, vectors, seen);
  for (const c of named) {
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
  const candidates = [...lexicalHits, ...named, ...close, ...nearby];
  return candidates.length > 0
    ? { orgId, source, kind, candidates, multi }
    : undefined;
};

export const pullSource = (info: SubjectInfo): Source => ({
  subject: info.subject,
  kind: "pr",
  text: `${info.title}\n${info.body}`,
  terms: new Set(info.terms),
  people: info.people,
  author: info.author,
  first: info.first,
  last: info.last,
});
