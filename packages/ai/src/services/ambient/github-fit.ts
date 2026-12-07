import { EventFit } from "@avazal/ambient/ports/event-fit";
import { Jev } from "@avazal/jev/jev";
import { TRIGGER_SENSITIVITY } from "@avazal/schema/ambient/policy";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Effect, Layer, Option } from "effect";
import { githubFitState } from "../../domain/ambient/github-input";
import { promptAnswers, promptQuestions } from "../../domain/ambient/questions";

const JEV_TIMEOUT = "10 seconds";

const clears = (trigger: Trigger, answers: Readonly<Record<string, number>>) =>
  (answers[trigger.prompt] ?? 0) >=
  TRIGGER_SENSITIVITY[trigger.sensitivity].about;

export const EventFitLive = Layer.effect(
  EventFit,
  Effect.gen(function* () {
    const jev = yield* Jev;

    const keep = Effect.fn("EventFit.keep")(function* (
      triggers: readonly Trigger[],
      event: Parameters<typeof githubFitState>[0]
    ) {
      const asking = triggers.filter(({ when }) => when.fitsPrompt);
      if (!Arr.isNonEmptyReadonlyArray(asking)) {
        return triggers;
      }
      const prompts = Arr.dedupe(asking.map(({ prompt }) => prompt));
      const decision = yield* jev
        .ask(promptQuestions(prompts), githubFitState(event))
        .pipe(
          Effect.annotateLogs({ meter: "github_fit" }),
          Effect.timeoutOption(JEV_TIMEOUT),
          Effect.catchAll((error) =>
            Effect.logWarning("jev failed, prompt-fit triggers skipped").pipe(
              Effect.annotateLogs({ reason: error.reason }),
              Effect.as(Option.none())
            )
          )
        );
      const answers = Option.match(decision, {
        onNone: () => ({}),
        onSome: ({ answers }) => promptAnswers(prompts, answers),
      });
      return triggers.filter(
        (trigger) => !trigger.when.fitsPrompt || clears(trigger, answers)
      );
    });

    return EventFit.of({ keep });
  })
);
