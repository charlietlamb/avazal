import type { Clusters } from "./clusters";
import type { OrgIndex, SubjectInfo } from "./org-index";
import type { MentionSignal, ScoreRequest } from "./proposal";
import { type SubjectKind, subjectKind } from "./subject-kind";
import { tokens } from "./text-tokens";

export type TargetKind = "pr" | "ticket";

interface Source {
  readonly author: string | undefined;
  readonly first: number;
  readonly kind: "thread" | "pr";
  readonly last: number;
  readonly people: ReadonlySet<string>;
  readonly subject: string;
  readonly terms: ReadonlySet<string>;
  readonly text: string;
}

export interface Candidate {
  readonly blocked: "lexical" | "people" | "mention";
  readonly bodyCover: number;
  readonly mention: MentionSignal | undefined;
  readonly target: SubjectInfo;
  readonly titleCover: number;
}

export interface Group {
  readonly candidates: readonly Candidate[];
  readonly kind: TargetKind;
  readonly orgId: string;
  readonly source: Source;
}

const blocking = {
  maxCandidates: 6,
  peopleCandidates: 3,
  minCover: 0.2,
  maxDfShare: 0.02,
  minMaxDf: 40,
  lookbackDays: 60,
  leadDays: 2,
  closedGraceDays: 14,
};

const DAY = 86_400_000;

const cover = (
  index: OrgIndex,
  terms: readonly string[],
  seen: ReadonlySet<string>
) => {
  let total = 0;
  let hit = 0;
  for (const term of terms) {
    const weight = index.idf(term);
    total += weight;
    hit += seen.has(term) ? weight : 0;
  }
  return total === 0 ? 0 : hit / total;
};

const inWindow = (source: Source, target: SubjectInfo) =>
  target.first <= source.last + blocking.leadDays * DAY &&
  target.first >= source.first - blocking.lookbackDays * DAY &&
  !(
    target.terminalAt !== undefined &&
    target.terminalAt < source.first - blocking.closedGraceDays * DAY
  );

const lexical = (index: OrgIndex, source: Source, kind: TargetKind) => {
  const maxDf = Math.max(
    blocking.minMaxDf,
    index.anchors * blocking.maxDfShare
  );
  const hits = new Map<string, number>();
  for (const term of source.terms) {
    const postings = index.postings.get(term);
    if (!postings || postings.size > maxDf) {
      continue;
    }
    const weight = index.idf(term);
    for (const subject of postings) {
      hits.set(subject, (hits.get(subject) ?? 0) + weight);
    }
  }
  return [...hits.keys()]
    .map((subject) => index.subjects.get(subject))
    .filter(
      (info): info is SubjectInfo =>
        info !== undefined && info.kind === kind && inWindow(source, info)
    );
};

const openAt = (source: Source, target: SubjectInfo) =>
  target.terminalAt === undefined || target.terminalAt >= source.first;

const byPeople = (
  index: OrgIndex,
  source: Source,
  kind: TargetKind,
  taken: ReadonlySet<string>
) => {
  const subjects = new Set<string>();
  for (const person of source.people) {
    for (const subject of index.anchorsByPerson.get(person) ?? []) {
      subjects.add(subject);
    }
  }
  return [...subjects]
    .map((subject) => index.subjects.get(subject))
    .filter(
      (info): info is SubjectInfo =>
        info !== undefined &&
        info.kind === kind &&
        info.subject !== source.subject &&
        !taken.has(info.subject) &&
        inWindow(source, info) &&
        openAt(source, info)
    )
    .sort(
      (a, b) =>
        Math.abs(a.first - source.first) - Math.abs(b.first - source.first)
    )
    .slice(0, blocking.peopleCandidates);
};

const candidateOf = (
  index: OrgIndex,
  source: Source,
  target: SubjectInfo,
  mention: MentionSignal | undefined,
  blocked: Candidate["blocked"]
): Candidate => {
  const title = tokens(target.title);
  const titleSet = new Set(title);
  return {
    blocked,
    target,
    titleCover: cover(index, title, source.terms),
    bodyCover: cover(
      index,
      target.terms.filter((term) => !titleSet.has(term)),
      source.terms
    ),
    mention,
  };
};

const stronger = (a: MentionSignal | undefined, b: MentionSignal) =>
  a && !a.hedged && (b.hedged || a.inFile) ? a : b;

const groupFor = (
  orgId: string,
  index: OrgIndex,
  source: Source,
  kind: TargetKind,
  requests: readonly ScoreRequest[]
): Group | undefined => {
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
    ? { orgId, source, kind, candidates }
    : undefined;
};

const missing = (
  kinds: ReadonlySet<SubjectKind> | undefined,
  kind: TargetKind
) => !kinds?.has(kind);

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
  for (const thread of index.threads.values()) {
    const has = kindsOf(thread.root);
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
      const group = missing(has, kind)
        ? groupFor(orgId, index, source, kind, requests.get(thread.root) ?? [])
        : undefined;
      if (group) {
        groups.push(group);
      }
    }
  }
  for (const info of index.subjects.values()) {
    if (info.kind !== "pr" || !missing(kindsOf(info.subject), "ticket")) {
      continue;
    }
    const group = groupFor(
      orgId,
      index,
      {
        subject: info.subject,
        kind: "pr",
        text: `${info.title}\n${info.body}`,
        terms: new Set(info.terms),
        people: info.people,
        author: info.author,
        first: info.first,
        last: info.last,
      },
      "ticket",
      requests.get(info.subject) ?? []
    );
    if (group) {
      groups.push(group);
    }
  }
  return groups;
};
