import type { Probability } from "@avazal/schema/ai/probability";
import type {
  Classification,
  MessageType,
} from "@avazal/schema/ambient/classification";
import type { LinkKind } from "@avazal/schema/ambient/links";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import { Duration, Option } from "effect";

export const FUZZY_CHECKS = 5;
export const SHOWN_LINKS = 3;
export const FUZZY_WINDOW = Duration.days(14);

export type FuzzyKind = Extract<LinkKind, "duplicate" | "answers">;

export const FUZZY_TYPES: Readonly<Record<FuzzyKind, readonly MessageType[]>> =
  {
    duplicate: ["bug"],
    answers: ["question", "request", "bug"],
  };

export interface FuzzyCheck {
  readonly kind: FuzzyKind;
  readonly threadId: string | null;
}

export interface FuzzyPlace {
  readonly direct: boolean;
  readonly threadId: string | null;
}

export const linkable = (label: Classification) => label.source !== "fallback";

const answersIn = (
  label: Classification,
  place: FuzzyPlace
): readonly FuzzyCheck[] => {
  if (place.threadId !== null && place.threadId !== label.message.id) {
    return [{ kind: "answers", threadId: place.threadId }];
  }
  return place.direct ? [{ kind: "answers", threadId: null }] : [];
};

export const fuzzyChecks = (
  label: Classification,
  place: FuzzyPlace
): readonly FuzzyCheck[] =>
  label.source === "jev"
    ? [
        ...(label.type === "bug"
          ? [{ kind: "duplicate" as const, threadId: null }]
          : []),
        ...answersIn(label, place),
      ]
    : [];

export const decideLink = (answer: Option.Option<Probability>) =>
  Option.filter(answer, (p) => p >= DEFAULT_AMBIENT_POLICY.thresholds.link);
