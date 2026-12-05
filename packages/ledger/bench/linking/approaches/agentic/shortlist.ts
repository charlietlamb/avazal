import type { LinkRel } from "../../../../src/links/link";
import type { LinkInput } from "../../../../src/links/link-input";
import { findMentions } from "../../../../src/links/mentions";
import {
  isAnchor,
  pullParts,
  subjectKind,
} from "../../../../src/links/subject-kind";
import { tokens } from "../../../../src/links/text-tokens";
import type { AsOfView } from "../../arena/contract";
import { eventCard } from "./evidence";
import type { Candidate } from "./score";

const workCriteria = { part_of: "The focal event belongs to this work item" };

const exactCriteria = (
  source: string,
  target: string
): Partial<Record<LinkRel, string>> => {
  switch (subjectKind(source)) {
    case "pr":
      return subjectKind(target) === "ticket"
        ? {
            implements:
              "The PR materially implements the ticket's requested change",
            fixes: "The PR expressly resolves the target ticket",
            refs: "The PR substantively refers to the ticket without implementing it",
          }
        : {
            refs: "The PR refers to the other PR as a linked dependency or follow-up",
          };
    case "deploy":
      return {
        touches: "The deployment includes changes from this exact target",
      };
    default:
      return { discusses: "The event materially discusses this exact target" };
  }
};

const mentionOf = (focal: LinkInput) =>
  findMentions(
    [
      ["title", focal.title],
      ["text", focal.text ?? ""],
    ],
    false
  );

const ranker = (focal: LinkInput) => {
  const query = new Set(tokens(`${focal.title} ${focal.text ?? ""}`));
  const mentions = mentionOf(focal);
  return (candidate: LinkInput) => {
    const pull = pullParts(candidate.subject);
    const rawId = candidate.subject.slice(candidate.subject.indexOf(":") + 1);
    const cited = mentions.some(
      ({ target }) =>
        target === candidate.subject ||
        target === rawId ||
        (pull &&
          (target === pull.number || target === `${pull.repo}#${pull.number}`))
    );
    const overlap = tokens(`${candidate.title} ${candidate.text ?? ""}`).filter(
      (term) => query.has(term)
    ).length;
    return (
      Number(cited) * 10 +
      overlap +
      (focal.actor && candidate.actor === focal.actor ? 0.5 : 0)
    );
  };
};

interface Shortlisted extends Candidate {
  readonly cards: readonly ReturnType<typeof eventCard>[];
  readonly subjects: readonly string[];
}

export const shortlistOf = (
  focal: LinkInput,
  view: AsOfView
): readonly Shortlisted[] => {
  const score = ranker(focal);
  const when = Date.parse(view.at);
  const ordered = view.events
    .filter(
      (event) =>
        event.organizationId === view.orgId &&
        event.subject !== focal.subject &&
        Date.parse(event.occurredAt) < when
    )
    .map((event) => ({ event, rank: score(event) }))
    .sort(
      (left, right) =>
        right.rank - left.rank ||
        Date.parse(right.event.occurredAt) - Date.parse(left.event.occurredAt)
    );
  const bySubject = Map.groupBy(ordered, ({ event }) => event.subject);
  const exact = [...bySubject]
    .filter(([subject]) => isAnchor(subjectKind(subject)))
    .slice(0, 4)
    .map(
      ([target, rows]): Shortlisted => ({
        level: "exact",
        target,
        criteria: exactCriteria(focal.subject, target),
        cards: rows.slice(0, 1).map(({ event }) => eventCard(event)),
        subjects: [target],
      })
    );
  const work = view
    .workItems()
    .flatMap(({ anchor, subjects }) => {
      if (subjects.includes(focal.subject)) {
        return [];
      }
      const rows = subjects
        .flatMap((subject) => bySubject.get(subject)?.slice(0, 1) ?? [])
        .sort((left, right) => right.rank - left.rank);
      return rows.length
        ? [{ anchor, subjects, rows, rank: rows[0]?.rank ?? 0 }]
        : [];
    })
    .sort((left, right) => right.rank - left.rank)
    .slice(0, 3);
  return [
    ...work.map(
      ({ anchor, subjects, rows }): Shortlisted => ({
        level: "work",
        target: anchor,
        criteria: workCriteria,
        cards: rows.slice(0, 2).map(({ event }) => eventCard(event)),
        subjects,
      })
    ),
    ...exact,
  ];
};
