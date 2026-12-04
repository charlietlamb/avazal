import type { LinkInput } from "../../../../src/links/link-input";
import { isAnchor, subjectKind } from "../../../../src/links/subject-kind";
import type { ContextInput } from "./context-input";
import { isMessage, newestFirst, textOf, timeOf } from "./conversation";

const email = /[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu;
const path = /\b[\w.-]+(?:\/[\w.-]+)+\.[a-z\d]+\b/giu;

const excerpt = (text: string, limit = 300) =>
  text.replaceAll(email, "[email]").trim().slice(0, limit);

const fileName = (file: unknown) => {
  if (typeof file === "string") {
    return [file];
  }
  if (!file || typeof file !== "object") {
    return [];
  }
  if ("path" in file && typeof file.path === "string") {
    return [file.path];
  }
  return "name" in file && typeof file.name === "string" ? [file.name] : [];
};

const filesOf = (events: readonly LinkInput[]) =>
  [
    ...new Set(
      events.flatMap(({ data, text }) => [
        ...(Array.isArray(data?.files) ? data.files.flatMap(fileName) : []),
        ...[...(text ?? "").slice(0, 2000).matchAll(path)].map(
          ([value]) => value
        ),
      ])
    ),
  ]
    .slice(0, 5)
    .map((value) => excerpt(value, 100));

const peopleOf = (events: readonly LinkInput[]) =>
  new Set(events.flatMap(({ actor }) => (actor ? [actor] : [])));

export const sourceCard = (
  focal: LinkInput,
  context: readonly LinkInput[]
) => ({
  kind: subjectKind(focal.subject),
  title: excerpt(focal.title, 140),
  text: excerpt(focal.text ?? "", 500),
  context: context.map((event) => ({
    sameAuthor: Boolean(focal.actor && event.actor === focal.actor),
    offsetMinutes: Math.round((timeOf(event) - timeOf(focal)) / 60_000),
    text: excerpt(textOf(event), 170),
  })),
});

const anchorCard = (event: LinkInput, events: readonly LinkInput[]) => ({
  subject: event.subject,
  kind: subjectKind(event.subject),
  title: excerpt(event.title, 160),
  text: excerpt(events.find((e) => e.text?.trim())?.text ?? "", 430),
  files: filesOf(events),
});

export const anchorCards = (focal: LinkInput, input: ContextInput) => {
  const workBySubject = new Map(
    input.membership.map(({ subject, work }) => [subject, work])
  );
  const groups = Map.groupBy(
    input.events.filter(
      ({ subject }) =>
        subject !== focal.subject && isAnchor(subjectKind(subject))
    ),
    ({ subject }) => subject
  );
  return [...groups].flatMap(([subject, events]) => {
    events.sort(newestFirst);
    const latest = events[0];
    return latest
      ? [
          {
            card: anchorCard(latest, events),
            people: peopleOf(events),
            at: timeOf(latest),
            work: workBySubject.get(subject) ?? subject,
          },
        ]
      : [];
  });
};

export type Anchor = ReturnType<typeof anchorCards>[number];

export const workCard = (
  anchors: readonly Anchor[],
  messages: readonly LinkInput[],
  author: string | undefined
) => ({
  anchors: anchors.slice(0, 4).map(({ card }) => ({
    title: card.title,
    subject: card.subject,
    files: card.files,
    text: excerpt(card.text, 130),
  })),
  files: filesOf(messages),
  participantCount: new Set(
    anchors.flatMap(({ people }) => [...people]).concat([...peopleOf(messages)])
  ).size,
  authorParticipated: Boolean(
    author &&
      (anchors.some(({ people }) => people.has(author)) ||
        messages.some(({ actor }) => actor === author))
  ),
  recentMessages: messages
    .filter(isMessage)
    .slice(0, 4)
    .map((event) => excerpt(textOf(event), 170)),
});

export const focusedWorkCard = (
  best: Anchor,
  others: readonly Anchor[],
  messages: readonly LinkInput[],
  author: string | undefined
) => ({
  bestAnchor: best.card.subject,
  otherAnchors: others.slice(0, 3).map(({ card }) => ({
    title: card.title,
    subject: card.subject,
    files: card.files,
  })),
  authorOnSibling: Boolean(
    author && others.some(({ people }) => people.has(author))
  ),
  recentMessages: messages
    .filter(isMessage)
    .slice(0, 3)
    .map((event) => excerpt(textOf(event), 170)),
});
