import { SendUndo } from "@avazal/ai/send-undo";
import { Outbox } from "@avazal/mail/outbox";
import { scheduledSend } from "@avazal/mail/outbox-domain";
import type { OutboxId, RescheduleRequest } from "@avazal/schema/outbox";
import { CurrentSession } from "@avazal/schema/principal";
import { Effect } from "effect";
import {
  rescheduleFailure,
  sendNowFailure,
  undoFailure,
} from "./outbox-errors";

interface OutboxCall {
  readonly path: { readonly outboxId: OutboxId };
}

export const cancelSend = ({ path }: OutboxCall) =>
  Effect.gen(function* () {
    return yield* (yield* SendUndo).cancel(
      yield* CurrentSession,
      path.outboxId
    );
  }).pipe(
    Effect.catchAll(undoFailure),
    Effect.withSpan("OutboxApi.cancel"),
    Effect.annotateLogs({ outboxId: path.outboxId })
  );

export const listScheduledSends = () =>
  Effect.gen(function* () {
    const entries = yield* (yield* Outbox).listScheduled(yield* CurrentSession);
    return entries.map(scheduledSend);
  }).pipe(Effect.withSpan("OutboxApi.scheduled"));

export const rescheduleSend = ({
  path,
  payload,
}: OutboxCall & { readonly payload: RescheduleRequest }) =>
  Effect.gen(function* () {
    const entry = yield* (yield* Outbox).reschedule(
      yield* CurrentSession,
      path.outboxId,
      payload.sendAt
    );
    return scheduledSend(entry);
  }).pipe(
    Effect.catchAll(rescheduleFailure),
    Effect.withSpan("OutboxApi.reschedule"),
    Effect.annotateLogs({ outboxId: path.outboxId })
  );

export const sendNowSend = ({ path }: OutboxCall) =>
  Effect.gen(function* () {
    const entry = yield* (yield* Outbox).sendNow(
      yield* CurrentSession,
      path.outboxId
    );
    return scheduledSend(entry);
  }).pipe(
    Effect.catchAll(sendNowFailure),
    Effect.withSpan("OutboxApi.sendNow"),
    Effect.annotateLogs({ outboxId: path.outboxId })
  );
