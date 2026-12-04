import type { LinkInput } from "../../../../src/links/link-input";
import { findMentions, textFields } from "../../../../src/links/mentions";
import { pullParts } from "../../../../src/links/subject-kind";

const suffix = /(?:ing|ed|s)$/u;
const words = /[a-z][a-z0-9]{2,}/gu;
const filePath =
  /[\w.-]+(?:\/[\w.-]+)*\.(?:[cm]?[jt]sx?|py|go|rs|rb|java|kt|swift|vue|sql|json|yaml|yml|css|scss|html|tsx?)(?![\w.-])/giu;
const stop = new Set(
  "after again also another before been being but can could does for from had has have here how into just like may more not now only our same should some that the their them then there these they this those through too use very was were what when where which who will with would you your".split(
    " "
  )
);

export const timestamp = ({ occurredAt }: LinkInput) => Date.parse(occurredAt);

export const eventWords = (event: LinkInput) =>
  [event.subject.startsWith("slack:") ? "" : event.title, event.text]
    .filter(Boolean)
    .join(" ");

export const tokens = (value: string) =>
  new Set(
    (
      value
        .toLowerCase()
        .replace(/https?:\/\/\S+/gu, "")
        .match(words) ?? []
    )
      .map((word) => (word.length > 4 ? word.replace(suffix, "") : word))
      .filter((word) => !stop.has(word))
  );

export const overlap = (a: ReadonlySet<string>, b: ReadonlySet<string>) => {
  const shared = [...a].filter((token) => b.has(token)).length;
  return {
    shared,
    similarity: a.size && b.size ? shared / Math.sqrt(a.size * b.size) : 0,
  };
};

export const paths = (event: LinkInput) =>
  new Set(
    [...textFields(eventWords(event), undefined, event.data)]
      .flatMap(
        ([, value]) =>
          value.replace(/https?:\/\/\S+/gu, "").match(filePath) ?? []
      )
      .map((path) => path.toLowerCase())
  );

export const references = (event: LinkInput, target: LinkInput) => {
  const targetPr = pullParts(target.subject);
  const focalPr = pullParts(event.subject);
  const scope = focalPr?.repo ?? event.data?.repo;
  return findMentions(
    textFields(eventWords(event), undefined, event.data),
    false
  )
    .filter((mention) => {
      switch (mention.kind) {
        case "key":
          return mention.target === target.subject;
        case "url":
          return (
            mention.target === target.subject || mention.target === target.url
          );
        case "repo-number":
          return mention.target === target.subject;
        case "pr-number":
          return (
            targetPr &&
            scope === targetPr.repo &&
            Number(mention.target) === targetPr.number
          );
        default:
          return false;
      }
    })
    .map(({ hedged, question, quote }) => ({ hedged, question, quote }));
};
