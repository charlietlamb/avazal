import type { JevError } from "@avazal/jev/jev";
import type { MeterUnavailable, SafeguardReached } from "@avazal/jev/jev-meter";
import type { NoulSpec } from "@avazal/jev/question";
import { Context, type Effect, Layer, Option } from "effect";

export interface JudgeQuestion extends NoulSpec {
  readonly name: string;
}

export interface JudgeDecision {
  readonly answers: Readonly<Record<string, number>>;
  readonly model: string;
}

export class LinkJudge extends Context.Tag("@avazal/ledger/LinkJudge")<
  LinkJudge,
  Option.Option<{
    readonly decide: (
      state: unknown,
      questions: readonly JudgeQuestion[],
      orgId: string
    ) => Effect.Effect<
      JudgeDecision,
      JevError | SafeguardReached | MeterUnavailable
    >;
    readonly model: string;
  }>
>() {}

export const NoLinkJudge = Layer.succeed(LinkJudge, Option.none());
