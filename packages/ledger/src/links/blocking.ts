import type { OrgIndex, SubjectInfo } from "./org-index";
import type { MentionSignal } from "./proposal";
import { tokens } from "./text-tokens";

export type TargetKind = "pr" | "ticket";

export interface Source {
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

export const blocking = {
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

export const lexical = (index: OrgIndex, source: Source, kind: TargetKind) => {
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

export const byPeople = (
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

export const candidateOf = (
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

export const stronger = (a: MentionSignal | undefined, b: MentionSignal) =>
  a && !a.hedged && (b.hedged || a.inFile) ? a : b;
