import { retryEnqueueOrDie } from "@avazal/jobs/retry-enqueue";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import { githubTriggers } from "../domain/triggers/github-triggers";
import { AmbientQueue } from "../ports/ambient-queue";
import { EventFit } from "../ports/event-fit";
import { GithubEvents } from "../repositories/github-events";
import { TriggerStore } from "../repositories/trigger-store";

export class GithubTriggerIntake extends Context.Tag(
  "@avazal/ambient/GithubTriggerIntake"
)<
  GithubTriggerIntake,
  { readonly process: (deliveryId: string) => Effect.Effect<void> }
>() {}

export const GithubTriggerIntakeLive = Layer.effect(
  GithubTriggerIntake,
  Effect.gen(function* () {
    const events = yield* GithubEvents;
    const store = yield* TriggerStore;
    const fit = yield* EventFit;
    const queue = yield* AmbientQueue;

    const process = Effect.fn("GithubTriggerIntake.process")(function* (
      deliveryId: string
    ) {
      const delivered = yield* events.of(deliveryId);
      if (Option.isNone(delivered)) {
        return yield* Effect.logInfo("delivery has no trigger event");
      }
      const { event, organizationId } = delivered.value;
      const watching = yield* store.enabledFor(organizationId, "github");
      const fitting = yield* fit.keep(githubTriggers(watching, event), event);
      if (!Arr.isNonEmptyReadonlyArray(fitting)) {
        return;
      }
      yield* retryEnqueueOrDie("github trigger fires", () =>
        queue.enqueue(
          fitting.map(({ id }) => ({
            _tag: "FireTrigger",
            triggerId: id,
            fired: { _tag: "Github", event },
          }))
        )
      );
      yield* Effect.logInfo("github event fired triggers").pipe(
        Effect.annotateLogs({ triggers: fitting.length })
      );
    });

    return GithubTriggerIntake.of({
      process: (deliveryId) =>
        process(deliveryId).pipe(Effect.annotateLogs({ deliveryId })),
    });
  })
);
