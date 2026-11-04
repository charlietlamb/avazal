import { SendUndo } from "@avazal/ai/send-undo";
import { Outbox } from "@avazal/mail/outbox";
import { scheduledSend } from "@avazal/mail/outbox-domain";
import { AvazalApi } from "@avazal/schema/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { rescheduleFailure, sendNowFailure, undoFailure } from "./errors";

export const OutboxApiLive = HttpApiBuilder.group(
  AvazalApi,
  "outbox",
  (handlers) =>
    Effect.gen(function* () {
      const undo = yield* SendUndo;
      const outbox = yield* Outbox;

      return handlers
        .handle("cancel", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            undo.cancel(member, path.outboxId)
          ).pipe(
            Effect.catchAll(undoFailure),
            Effect.withSpan("OutboxApi.cancel"),
            Effect.annotateLogs({ outboxId: path.outboxId })
          )
        )
        .handle("scheduled", () =>
          Effect.flatMap(CurrentMember, outbox.listScheduled).pipe(
            Effect.map((entries) => entries.map(scheduledSend)),
            Effect.withSpan("OutboxApi.scheduled")
          )
        )
        .handle("reschedule", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            outbox.reschedule(member, path.outboxId, payload.sendAt)
          ).pipe(
            Effect.map(scheduledSend),
            Effect.catchAll(rescheduleFailure),
            Effect.withSpan("OutboxApi.reschedule"),
            Effect.annotateLogs({ outboxId: path.outboxId })
          )
        )
        .handle("sendNow", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            outbox.sendNow(member, path.outboxId)
          ).pipe(
            Effect.map(scheduledSend),
            Effect.catchAll(sendNowFailure),
            Effect.withSpan("OutboxApi.sendNow"),
            Effect.annotateLogs({ outboxId: path.outboxId })
          )
        );
    })
);
