import { Database } from "@avazal/db/client";
import { chatAccount } from "@avazal/db/schema";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import type {
  PauseReason,
  Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { and, asc, eq } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import { AmbientNotices } from "./notices/notices";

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
    const notices = yield* AmbientNotices;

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
      yield* notices
        .send(
          { organizationId: owner.organizationId, userId: owner.userId },
          { stepKey },
          Effect.succeed({
            effect: {
              _tag: "Notify" as const,
              subject,
              who: owner.memberId,
              template,
              triggerId: trigger.id,
              ...(pauseReason === undefined ? {} : { pauseReason }),
            },
            recipientId: owner.userId,
            target: subject,
          })
        )
        .pipe(
          Effect.catchTag("BudgetExceeded", () =>
            Effect.logWarning("trigger notice over budget")
          ),
          Effect.catchTag("JobQueueError", (error) =>
            Effect.logError("trigger notice not enqueued", error)
          )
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
