import type { LinkInput } from "../../../../src/links/link-input";
import { isAnchor, subjectKind } from "../../../../src/links/subject-kind";
import {
  eventWords,
  overlap,
  paths,
  references,
  timestamp,
  tokens,
} from "./signals";

export const before = (a: LinkInput, b: LinkInput) =>
  timestamp(a) - timestamp(b) || a.seq - b.seq || a.id.localeCompare(b.id);

export const visible = (focal: LinkInput, events: readonly LinkInput[]) =>
  events
    .filter(
      (event) =>
        event.organizationId === focal.organizationId &&
        event.id !== focal.id &&
        timestamp(event) < timestamp(focal)
    )
    .sort(before);

export const anchors = (events: readonly LinkInput[]) => [
  ...new Map(
    events
      .filter((event) => isAnchor(subjectKind(event.subject)))
      .map((event) => [event.subject, event])
  ).values(),
];

export const profile = (event: LinkInput) => ({
  event,
  terms: tokens(eventWords(event)),
  files: paths(event),
});
export type Profile = ReturnType<typeof profile>;

const rollout = /\b(?:deploy(?:ed|ment)?|shipped|rolled out|merged)\b/iu;
const day = 86_400_000;

export const evidenceOf = (focal: Profile, target: Profile) => {
  const matches = references(focal.event, target.event);
  const ref = matches.some(({ hedged }) => !hedged);
  const files = [...focal.files].filter((file) => target.files.has(file));
  const { shared, similarity } = overlap(focal.terms, target.terms);
  const elapsed = timestamp(focal.event) - timestamp(target.event);
  const recentMerge =
    target.event.type.endsWith(".merged") &&
    rollout.test(eventWords(focal.event)) &&
    elapsed >= 0 &&
    elapsed < day;
  const weakRef = matches.length ? 0.12 : 0;
  const score =
    (ref ? 2 : weakRef) +
    (files.length ? 1 : 0) +
    similarity +
    (recentMerge && shared >= 2 ? 0.18 : 0);
  return {
    score,
    ref,
    files,
    shared,
    recentMerge,
    evidence: [
      ...(ref ? ["resolved reference"] : []),
      ...files.map((file) => `shared file ${file}`),
      ...(shared ? [`${shared} shared terms`] : []),
      ...(recentMerge && shared >= 2 ? ["recent merge and rollout terms"] : []),
    ],
  };
};
