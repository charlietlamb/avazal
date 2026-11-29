import { Database } from "@avazal/db/client";
import { chatAccount } from "@avazal/db/schema";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import type {
  PauseReason,
  Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { type ObjectRef, refKey } from "@avazal/schema/refs/object-ref";
import { and, asc, eq } from "drizzle-orm";
import { Array as Arr, Clock, Context, Effect, Layer, Option } from "effect";
import { ReceiptStore } from "../../repositories/receipt-store";
import { TriggerStore } from "../../repositories/trigger-store";

export interface PausedTrigger {
  readonly owner: Member;
  readonly reason: PauseReason;
  readonly since: Date;
  readonly trigger: Trigger;
}

export class PauseNotices extends Context.Tag("@avazal/ambient/PauseNotices")<
  PauseNotices,
  { readonly send: (paused: PausedTrigger) => Effect.Effect<void> }
>() {}

export const PauseNoticesLive = Layer.effect(
  PauseNotices,
  Effect.gen(function* () {
    const db = yield* Database;
    const receipts = yield* ReceiptStore;

    const chatMemberOf = (owner: Member) =>
      Effect.map(
        Effect.promise(() =>
          db
            .select({ member: chatAccount.memberExternalId })
            .from(chatAccount)
            .where(
              and(
                eq(chatAccount.organizationId, owner.organizationId),
                eq(chatAccount.userId, owner.userId),
                eq(chatAccount.status, "active")
              )
            )
            .orderBy(asc(chatAccount.createdAt))
            .limit(1)
        ),
        Arr.head
      );

    const send = Effect.fn("PauseNotices.send")(function* ({
      owner,
      trigger,
      reason,
      since,
    }: PausedTrigger) {
      const account = yield* chatMemberOf(owner);
      if (Option.isNone(account)) {
        return yield* Effect.logInfo(
          "trigger pause notice skipped: the owner has no chat account"
        );
      }
      const subject: ObjectRef = {
        _tag: "ChatMember",
        member: account.value.member,
      };
      yield* receipts.insert(
        {
          actorId: owner.userId,
          organizationId: owner.organizationId,
          recipientId: owner.userId,
          origin: {
            stepKey: stepKeys.triggerPaused(trigger.id, since),
          },
          effect: {
            _tag: "Notify",
            subject,
            who: owner.memberId,
            template: "trigger_paused",
            triggerId: trigger.id,
            pauseReason: reason,
          },
          subject: refKey(subject),
          target: subject,
        },
        new Date(yield* Clock.currentTimeMillis)
      );
    });

    return PauseNotices.of({
      send: (paused) =>
        send(paused).pipe(
          Effect.annotateLogs({
            triggerId: paused.trigger.id,
            reason: paused.reason,
          })
        ),
    });
  })
);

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
    const notices = yield* PauseNotices;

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
      yield* notices.send({ owner, trigger, reason, since: since.value });
    });

    return TriggerPauses.of({ pause });
  })
);
