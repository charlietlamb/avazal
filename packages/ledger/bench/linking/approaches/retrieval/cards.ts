import type { LinkInput } from "../../../../src/links/link-input";
import { findMentions, textFields } from "../../../../src/links/mentions";
import { threadRootOf } from "../../../../src/links/structural";
import { isAnchor, subjectKind } from "../../../../src/links/subject-kind";

const CARD_LIMIT = 1200;

export const timeOf = ({ occurredAt }: LinkInput) => Date.parse(occurredAt);

export const byTime = (a: LinkInput, b: LinkInput) =>
  timeOf(a) - timeOf(b) || a.seq - b.seq;

const cardOf = (events: readonly LinkInput[]) =>
  [
    ...new Set(
      events.flatMap(({ subject, title, text }) =>
        subjectKind(subject) === "message" ? [text] : [title, text]
      ).filter(Boolean)
    ),
  ]
    .join("\n")
    .slice(0, CARD_LIMIT);

export const mentionsOf = ({ title, text, data }: LinkInput) =>
  findMentions(textFields(title, text, data), true);

export const conversationOf = (
  focal: LinkInput,
  events: readonly LinkInput[]
) => {
  if (subjectKind(focal.subject) !== "message") {
    return [focal];
  }
  const root = threadRootOf(focal);
  return [
    focal,
    ...events
      .filter((event) => event.id !== focal.id && threadRootOf(event) === root)
      .slice(-4)
      .reverse(),
  ];
};

export const queryOf = cardOf;

export const extractiveHyde = (
  conversation: readonly LinkInput[],
  kind: "pr" | "ticket"
) => {
  const report = cardOf(conversation);
  if (!report) {
    return "";
  }
  const task =
    kind === "ticket" ? "Issue: track reported behavior" : "Pull request: fix reported behavior";
  return `${task}: ${report}`.slice(0, CARD_LIMIT);
};

export const anchorsOf = (focal: LinkInput, events: readonly LinkInput[]) =>
  [
    ...Map.groupBy(
      events.filter(
        ({ subject }) =>
          subject !== focal.subject && isAnchor(subjectKind(subject))
      ),
      ({ subject }) => subject
    ),
  ].map(([subject, versions]) => ({
    subject,
    kind: subjectKind(subject),
    first: timeOf(versions[0] ?? focal),
    last: timeOf(versions.at(-1) ?? focal),
    mergedAt: versions.find(
      ({ type, data }) =>
        type.endsWith(".merged") ||
        data?.merged === true ||
        data?.state === "merged"
    )?.occurredAt,
    text: cardOf([...versions].reverse()),
    versions,
  }));

export type Anchor = ReturnType<typeof anchorsOf>[number];
