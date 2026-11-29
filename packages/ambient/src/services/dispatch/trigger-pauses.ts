import type {
  PauseReason,
  Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import { TriggerStore } from "../../repositories/trigger-store";
import { TriggerNotices } from "../trigger-notices";

export interface TriggerPausesShape {
  readonly pause: (
    owner: Member,
    trigger: Trigger,
    reason: PauseReason,
    until: Date | null
  ) => Effect.Effect<void>;
}

export class TriggerPauses extends Context.Tag("@avazal/ambient/TriggerPauses")<
  TriggerPauses,
  TriggerPausesShape
>() {}

export const TriggerPausesLive = Layer.effect(
  TriggerPauses,
  Effect.gen(function* () {
    const store = yield* TriggerStore;
    const notices = yield* TriggerNotices;

    const pause = Effect.fn("TriggerPauses.pause")(function* (
      owner: Member,
      trigger: Trigger,
      reason: PauseReason,
      until: Date | null
    ) {
      const since = yield* store.pause(
        owner.organizationId,
        trigger.id,
        reason,
        until
      );
      if (Option.isNone(since)) {
        return;
      }
      yield* Effect.logInfo("trigger paused").pipe(
        Effect.annotateLogs({ reason })
      );
      yield* notices.paused({ owner, trigger, reason, since: since.value });
    });

    return TriggerPauses.of({ pause });
  })
);
