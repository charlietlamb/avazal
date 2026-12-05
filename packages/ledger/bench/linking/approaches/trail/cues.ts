import type { OrgRun } from "../../../../src/links/extract";
import { repoOf } from "../../../../src/links/joins";
import type { LinkRel } from "../../../../src/links/link";
import type { LinkInput } from "../../../../src/links/link-input";
import {
  branchSlot,
  type OrgIndex,
  type SubjectInfo,
} from "../../../../src/links/org-index";
import { isAnchor, subjectKind } from "../../../../src/links/subject-kind";
import { tokens } from "../../../../src/links/text-tokens";

export interface Cue {
  readonly method: string;
  readonly named?: boolean;
  readonly relation?: LinkRel;
  readonly target: string;
}

const IGNORED = new Set(["reply_to", "same_person", "from", "merged_as"]);
const STRUCTURAL = new Set<LinkRel>(["child_of", "ships", "contains"]);
const INVERSE: Partial<Record<LinkRel, LinkRel>> = { child_of: "contains" };
const BULLET = /^\s*(?:[-*•]|\d+[.)])?\s*(?:#\d+\s*)?/u;
const REVERT =
  /^\s*(?:revert(?:s|ing)?|back(?:ing)? out|roll(?:ing)? back|undo)\b[\s:"']*/iu;
const CLAUSE = /[;.]/u;
const REVERT_MIN = 0.4;

const normal = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const anchors = (index: OrgIndex, focal: LinkInput) =>
  [...index.subjects.values()].filter(
    (info) => isAnchor(info.kind) && info.subject !== focal.subject
  );

const extracted = (run: OrgRun, focal: LinkInput): Cue[] =>
  run.produced.flatMap(({ proposal }) =>
    proposal.fromSubject === focal.subject &&
    !IGNORED.has(proposal.rel) &&
    run.state.index.subjects.has(proposal.to) &&
    isAnchor(subjectKind(proposal.to))
      ? [
          {
            target: proposal.to,
            method: `${proposal.rel}/${proposal.method}`,
            ...(STRUCTURAL.has(proposal.rel) ? { relation: proposal.rel } : {}),
          },
        ]
      : []
  );

const inbound = (run: OrgRun, focal: LinkInput): Cue[] =>
  run.produced.flatMap(({ proposal }) => {
    const relation = INVERSE[proposal.rel];
    return proposal.to === focal.subject &&
      relation &&
      proposal.fromSubject !== focal.subject
      ? [
          {
            target: proposal.fromSubject,
            method: `${proposal.rel}/${proposal.method}/inverse`,
            relation,
          },
        ]
      : [];
  });

const narrowed = (
  matches: readonly SubjectInfo[],
  keep: (info: SubjectInfo) => boolean
) => {
  const kept = matches.filter(keep);
  return kept.length ? kept : matches;
};

const unique = (matches: readonly SubjectInfo[]) => {
  const pool = narrowed(
    narrowed(matches, ({ kind }) => kind === "pr"),
    ({ mergedAt }) => mergedAt !== undefined
  );
  return pool.length === 1 ? pool[0] : undefined;
};

const titled = (index: OrgIndex, focal: LinkInput): Cue[] => {
  const byTitle = Map.groupBy(anchors(index, focal), ({ title }) =>
    normal(title)
  );
  const lines = (focal.text ?? "")
    .split("\n")
    .map((line) => normal(line.replace(BULLET, "")))
    .filter((line) => line.length > 12 && line !== normal(focal.title ?? ""));
  return lines.flatMap((line) => {
    const match = unique(byTitle.get(line) ?? []);
    return match ? [{ target: match.subject, method: "title-line" }] : [];
  });
};

const reverted = (index: OrgIndex, focal: LinkInput): Cue[] => {
  if (subjectKind(focal.subject) !== "pr") {
    return [];
  }
  const said = [focal.title ?? "", focal.text ?? ""].find((field) =>
    REVERT.test(field)
  );
  if (!said) {
    return [];
  }
  const wanted = new Set(
    tokens(said.replace(REVERT, "").split(CLAUSE)[0] ?? "")
  );
  const weight = (terms: Iterable<string>) =>
    [...terms].reduce((sum, term) => sum + index.idf(term), 0);
  const jaccard = (title: string) => {
    const terms = new Set(tokens(title));
    const union = weight(new Set([...terms, ...wanted]));
    return union
      ? weight([...terms].filter((term) => wanted.has(term))) / union
      : 0;
  };
  const best = anchors(index, focal)
    .filter(
      ({ kind, first }) => kind === "pr" && first < Date.parse(focal.occurredAt)
    )
    .map((info) => ({ info, share: jaccard(info.title) }))
    .sort((a, b) => b.share - a.share);
  const [top, next] = best;
  return top && top.share >= REVERT_MIN && top.share > (next?.share ?? 0)
    ? [{ target: top.info.subject, method: "revert" }]
    : [];
};

const stacked = (index: OrgIndex, focal: LinkInput): Cue[] => {
  const base = focal.data?.baseRef;
  const repo = repoOf(focal.subject);
  if (
    !(subjectKind(focal.subject) === "pr" && typeof base === "string" && repo)
  ) {
    return [];
  }
  const at = Date.parse(focal.occurredAt);
  const open = [
    ...(index.branchOwners.get(branchSlot(repo, base)) ?? []),
  ].filter((owner) => {
    const info = index.subjects.get(owner);
    return (
      owner !== focal.subject &&
      info?.kind === "pr" &&
      info.first <= at &&
      (info.terminalAt === undefined || info.terminalAt >= at)
    );
  });
  return open.length === 1 && open[0]
    ? [{ target: open[0], method: "stacked-base", relation: "refs" }]
    : [];
};

export const cuesOf = (run: OrgRun, focal: LinkInput): Cue[] => {
  const { index } = run.state;
  const found = [
    ...extracted(run, focal),
    ...inbound(run, focal),
    ...stacked(index, focal),
    ...titled(index, focal),
    ...reverted(index, focal),
  ];
  const structuralLast = [
    ...found.filter(({ relation }) => !relation),
    ...found.filter(({ relation }) => relation),
  ];
  const textual = new Set(
    found.filter(({ relation }) => !relation).map(({ target }) => target)
  );
  return [
    ...new Map(structuralLast.map((cue) => [cue.target, cue])).values(),
  ].map((cue) =>
    cue.relation && textual.has(cue.target) ? { ...cue, named: true } : cue
  );
};
