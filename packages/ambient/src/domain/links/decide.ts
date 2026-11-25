import type { Probability } from "@avazal/schema/ai/probability";
import type {
  Classification,
  MessageType,
} from "@avazal/schema/ambient/classification";
import type { LinkKind } from "@avazal/schema/ambient/links";
import { Duration, Option } from "effect";

export const FUZZY_THRESHOLD = 0.9;
export const FUZZY_CHECKS = 5;
export const SHOWN_LINKS = 3;
export const FUZZY_WINDOW = Duration.days(14);

export type FuzzyKind = Extract<LinkKind, "duplicate" | "answers">;

export const FUZZY_TYPES: Readonly<Record<FuzzyKind, readonly MessageType[]>> =
  {
    duplicate: ["bug"],
    answers: ["question", "request"],
  };

export const linkable = (label: Classification) => label.source !== "fallback";

export const fuzzyKinds = (label: Classification): readonly FuzzyKind[] =>
  label.source === "jev"
    ? (Object.keys(FUZZY_TYPES) as FuzzyKind[]).filter((kind) =>
        FUZZY_TYPES[kind].includes(label.type)
      )
    : [];

export const decideLink = (answer: Option.Option<Probability>) =>
  Option.filter(answer, (p) => p >= FUZZY_THRESHOLD);
