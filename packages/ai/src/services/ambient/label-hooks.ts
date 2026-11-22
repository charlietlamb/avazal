import type {
  Classification,
  MessageRef,
} from "@avazal/schema/ambient/classification";
import { Context, DateTime, Effect, Option } from "effect";
import { LABEL_QUESTIONS } from "../../domain/ambient/questions";
import { AmbientLabels } from "../../repositories/ambient/ambient-labels";
import type { Questions } from "../jev/jev";

export interface LabelTarget {
  readonly message: MessageRef;
  readonly organizationId: string;
}

export interface LabelHooksShape {
  readonly labelled: (
    target: LabelTarget,
    label: Classification,
    answers: Readonly<Record<string, unknown>>
  ) => Effect.Effect<void>;
  readonly questions: (target: LabelTarget) => Effect.Effect<Questions>;
}

export class LabelHooks extends Context.Tag("@avazal/ai/LabelHooks")<
  LabelHooks,
  LabelHooksShape
>() {}

export const labelQuestions = (
  target: LabelTarget
): Effect.Effect<typeof LABEL_QUESTIONS> =>
  Effect.flatMap(Effect.serviceOption(LabelHooks), (hooks) =>
    Option.match(hooks, {
      onNone: () => Effect.succeed(LABEL_QUESTIONS),
      onSome: (some) =>
        Effect.map(some.questions(target), (extra) => ({
          ...extra,
          ...LABEL_QUESTIONS,
        })),
    })
  );

export const recordLabel = (
  target: LabelTarget,
  label: Classification,
  answers: Readonly<Record<string, unknown>> = {}
) =>
  Effect.gen(function* () {
    const labels = yield* AmbientLabels;
    const written = yield* labels.write(
      target.organizationId,
      label,
      yield* DateTime.nowAsDate
    );
    if (written && label.source !== "fallback") {
      const hooks = yield* Effect.serviceOption(LabelHooks);
      yield* Option.match(hooks, {
        onNone: () => Effect.void,
        onSome: (some) => some.labelled(target, label, answers),
      });
    }
    return written;
  }).pipe(
    Effect.withSpan("AmbientLabels.record"),
    Effect.annotateLogs({ source: label.source, type: label.type })
  );
