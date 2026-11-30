import { Database } from "@avazal/db/client";
import { retryEnqueue } from "@avazal/jobs/retry-enqueue";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import type { Member } from "@avazal/schema/principal";
import { refKey } from "@avazal/schema/refs/object-ref";
import { Array as Arr, Config, Effect, Layer, Option } from "effect";
import type { AmbientJob } from "../../domain/jobs";
import { messageObject } from "../../domain/links/message-object";
import { AmbientQueue } from "../../ports/ambient-queue";
import { type LabelArrival, LabelArrivals } from "../../ports/label-arrivals";
import { ambientChanged } from "../../repositories/assistant/ambient-changed";
import {
  ArrivalRecipients,
  ArrivalRecipientsLive,
  type Recipient,
} from "../../repositories/assistant/arrival-recipients";
import { ReceiptStore } from "../../repositories/receipt-store";
import { AmbientState } from "../ambient-state";
import { AmbientNotices } from "../notices/notices";

const RecipientsMax = Config.integer("AMBIENT_RECIPIENTS_MAX").pipe(
  Config.withDefault(200)
);

export const RECIPIENT_BATCH = 50;

export const LabelArrivalsLive = Layer.effect(
  LabelArrivals,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* ArrivalRecipients;
    const state = yield* AmbientState;
    const notices = yield* AmbientNotices;
    const queue = yield* AmbientQueue;
    const receipts = yield* ReceiptStore;
    const max = yield* RecipientsMax;

    const ownersOf = (organizationId: string, message: MessageRef) => {
      const key = refKey(messageObject(message));
      return Effect.map(receipts.forSubjects(organizationId, [key]), (found) =>
        (found.get(key) ?? []).flatMap(
          ({ actorId, effect, recipientId, undoneAt }) =>
            effect._tag === "CreateTask" && undoneAt === undefined
              ? [actorId, ...(recipientId === null ? [] : [recipientId])]
              : []
        )
      );
    };

    const warn = (
      member: Member,
      message: MessageRef,
      threadRootId: string | null
    ) => {
      const subject = messageObject(message, threadRootId);
      return notices
        .send(
          member,
          {
            stepKey: stepKeys.urgent(
              message.conversationId,
              message.id,
              member.userId
            ),
          },
          Effect.succeed({
            effect: {
              _tag: "Notify" as const,
              subject,
              who: member.memberId,
              template: "urgent" as const,
            },
            recipientId: member.userId,
            target: subject,
          })
        )
        .pipe(
          Effect.asVoid,
          Effect.catchTags({
            BudgetExceeded: (error) =>
              Effect.logWarning("urgent notice over budget", error),
            JobQueueError: Effect.die,
          })
        );
    };

    const arrive =
      (message: MessageRef, threadRootId: string | null) =>
      ({ homeOpened, member }: Recipient) =>
        Effect.gen(function* () {
          const verdict = yield* state
            .messages(member, [message], "live")
            .pipe(
              Effect.map((found) =>
                Option.flatMap(Arr.head(found), ({ verdict }) =>
                  Option.fromNullable(verdict)
                )
              )
            );
          if (Option.isNone(verdict)) {
            return [];
          }
          if (verdict.value.priority === "urgent") {
            yield* warn(member, message, threadRootId);
          }
          return verdict.value.owed !== null && homeOpened
            ? [{ _tag: "RefreshHome" as const, userId: member.userId }]
            : [];
        }).pipe(
          Effect.catchAllDefect((defect) =>
            Effect.logError("arrival not delivered", defect).pipe(
              Effect.as<readonly AmbientJob[]>([])
            )
          )
        );

    const refreshed = (jobs: readonly AmbientJob[]) =>
      jobs.length === 0
        ? Effect.void
        : retryEnqueue("home refresh", () => queue.enqueue(jobs));

    const labelled = (arrival: LabelArrival) =>
      Effect.gen(function* () {
        const { message, organizationId } = arrival;
        const owners = yield* ownersOf(organizationId, message);
        const found = yield* store.candidates(organizationId, message, owners);
        if (Option.isNone(found)) {
          return yield* Effect.logInfo("labelled message is gone");
        }
        const { threadRootId, userIds, workspaceId } = found.value;
        yield* ambientChanged(db, organizationId, workspaceId, message);
        if (userIds.length > max) {
          yield* Effect.logWarning("recipients capped").pipe(
            Effect.annotateLogs({ candidates: userIds.length, max })
          );
        }
        yield* Effect.forEach(
          Arr.chunksOf(Arr.take(userIds, max), RECIPIENT_BATCH),
          (batch) =>
            store.members(organizationId, batch).pipe(
              Effect.flatMap((people) =>
                Effect.forEach(people, arrive(message, threadRootId), {
                  concurrency: 10,
                })
              ),
              Effect.flatMap((jobs) => refreshed(jobs.flat()))
            ),
          { discard: true }
        );
      }).pipe(
        Effect.catchAllDefect((defect) =>
          Effect.logError("label arrivals failed", defect)
        ),
        Effect.withSpan("LabelArrivals.labelled"),
        Effect.annotateLogs({
          conversationId: arrival.message.conversationId,
          messageId: arrival.message.id,
        })
      );

    return LabelArrivals.of({ labelled });
  })
).pipe(Layer.provide(ArrivalRecipientsLive));
