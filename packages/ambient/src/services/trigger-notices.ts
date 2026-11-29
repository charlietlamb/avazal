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
import { ReceiptStore, ReceiptStoreLive } from "../repositories/receipt-store";

interface PausedTrigger {
  readonly owner: Member;
  readonly reason: PauseReason;
  readonly since: Date;
  readonly trigger: Trigger;
}

export interface TriggerNoticesShape {
  readonly paused: (paused: PausedTrigger) => Effect.Effect<void>;
  readonly turnOn: (
    owner: Member,
    trigger: Trigger,
    savedAt: Date
  ) => Effect.Effect<void>;
}

export class TriggerNotices extends Context.Tag(
  "@avazal/ambient/TriggerNotices"
)<TriggerNotices, TriggerNoticesShape>() {}

interface OwnerNotice {
  readonly owner: Member;
  readonly pauseReason?: PauseReason;
  readonly stepKey: string;
  readonly template: "trigger_paused" | "trigger_turn_on";
  readonly trigger: Trigger;
}

export const TriggerNoticesLive = Layer.effect(
  TriggerNotices,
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

    const notify = Effect.fn("TriggerNotices.notify")(function* ({
      owner,
      trigger,
      template,
      stepKey,
      pauseReason,
    }: OwnerNotice) {
      const account = yield* chatMemberOf(owner);
      if (Option.isNone(account)) {
        return yield* Effect.logInfo(
          "trigger notice skipped: the owner has no chat account"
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
          origin: { stepKey },
          effect: {
            _tag: "Notify",
            subject,
            who: owner.memberId,
            template,
            triggerId: trigger.id,
            ...(pauseReason === undefined ? {} : { pauseReason }),
          },
          subject: refKey(subject),
          target: subject,
        },
        new Date(yield* Clock.currentTimeMillis)
      );
    });

    return TriggerNotices.of({
      paused: ({ owner, trigger, reason, since }) =>
        notify({
          owner,
          trigger,
          template: "trigger_paused",
          stepKey: stepKeys.triggerPaused(trigger.id, since),
          pauseReason: reason,
        }).pipe(Effect.annotateLogs({ triggerId: trigger.id, reason })),
      turnOn: (owner, trigger, savedAt) =>
        notify({
          owner,
          trigger,
          template: "trigger_turn_on",
          stepKey: stepKeys.triggerTurnOn(trigger.id, savedAt),
        }).pipe(Effect.annotateLogs({ triggerId: trigger.id })),
    });
  })
);

export const TriggerNoticesStored = TriggerNoticesLive.pipe(
  Layer.provide(ReceiptStoreLive)
);
