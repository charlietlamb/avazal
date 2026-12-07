import { Schema } from "effect";
import { MAX_REF_ID } from "./trigger-limits";

export const PromptRefKind = Schema.Literal(
  "channel",
  "person",
  "agent",
  "list"
);
export type PromptRefKind = typeof PromptRefKind.Type;

export const PromptRefTarget = Schema.Struct({
  kind: PromptRefKind,
  id: Schema.NonEmptyTrimmedString.pipe(
    Schema.maxLength(MAX_REF_ID)
  ).annotations({
    description:
      "A conversation id or `@dms`, a member user id, an agent connection id or `avazal`, or a list file id.",
  }),
  label: Schema.NonEmptyTrimmedString,
});
export type PromptRefTarget = typeof PromptRefTarget.Type;

export const PromptRef = Schema.Struct({
  ...PromptRefTarget.fields,
  start: Schema.NonNegativeInt,
  end: Schema.NonNegativeInt,
});
export type PromptRef = typeof PromptRef.Type;

export const PROMPT_TEXT_MAX = 2000;
export const PROMPT_REFS_MAX = 24;

const SIGIL: Readonly<Record<PromptRefKind, string>> = {
  channel: "#",
  person: "@",
  agent: "@",
  list: "",
};

export const isPlaceId = (id: string) => id.startsWith("@");

export const refSigil = ({ id, kind }: Pick<PromptRef, "id" | "kind">) =>
  kind === "channel" && isPlaceId(id) ? "" : SIGIL[kind];

export const refText = (ref: Pick<PromptRef, "id" | "kind" | "label">) =>
  `${refSigil(ref)}${ref.label}`;

export const PromptRefs = Schema.Array(PromptRef)
  .pipe(Schema.maxItems(PROMPT_REFS_MAX))
  .annotations({
    identifier: "PromptRefs",
    description: "What the owner picked in the words, by id and position.",
  });

const pointsAtItself =
  (text: string) =>
  (ref: PromptRef): boolean =>
    ref.start < ref.end && text.slice(ref.start, ref.end) === refText(ref);

const inOrder = (refs: readonly PromptRef[]) =>
  refs.every(
    (ref, index) => index === 0 || (refs[index - 1]?.end ?? 0) <= ref.start
  );

export const REFS_MISPLACED = "Each reference has to point at its own words.";

export const refsPointAt = (text: string, refs: readonly PromptRef[]) =>
  refs.every(pointsAtItself(text)) && inOrder(refs);

export const TriggerPrompt = Schema.Struct({
  text: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(PROMPT_TEXT_MAX)),
  refs: PromptRefs,
})
  .pipe(
    Schema.filter(({ refs, text }) => refsPointAt(text, refs) || REFS_MISPLACED)
  )
  .annotations({
    identifier: "TriggerPrompt",
    description:
      "The owner's own words, kept verbatim, and the channels, people, agents and lists they picked in them.",
  });
export type TriggerPrompt = typeof TriggerPrompt.Type;

export const refsOf = (
  refs: readonly PromptRefTarget[],
  kind: PromptRefKind
): readonly string[] => [
  ...new Set(refs.flatMap((ref) => (ref.kind === kind ? [ref.id] : []))),
];
