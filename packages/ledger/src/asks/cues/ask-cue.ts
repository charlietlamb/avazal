import { Data } from "effect";
import type { AskKind, AskReason } from "../../schema/inbox";
import type { JsonPath } from "../../sources/generic/mapping";
import type { CueEvent } from "./addressees";

interface AtPath {
  readonly path: JsonPath;
  readonly template: string;
}

export type Addressing = Data.TaggedEnum<{
  Mentions: AtPath;
  RootAuthor: Record<never, never>;
  Field: AtPath;
}>;
export const Addressing = Data.taggedEnum<Addressing>();

type AskQuestion = "asksAction" | "requestsWork" | "answers" | "withdraws";

export type Judged<Mode extends string, Question extends AskQuestion> =
  | { readonly _tag: "none" }
  | { readonly _tag: Mode; readonly question: Question };

export const NO_JUDGE = { _tag: "none" } as const;

export interface AskCue {
  readonly accepts?: (event: CueEvent) => boolean;
  readonly addressing: Addressing;
  readonly judge: Judged<"filter" | "required", "asksAction">;
  readonly kind: AskKind;
  readonly on: "any" | "reply";
  readonly reason: AskReason;
  readonly selfTarget?: true;
  readonly type: string;
}
