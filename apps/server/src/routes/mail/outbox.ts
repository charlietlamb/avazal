import { SendUndo } from "@avazal/ai/send-undo";
import { Outbox } from "@avazal/mail/outbox";
import { scheduledSend } from "@avazal/mail/outbox-domain";
import { CurrentSession } from "@avazal/schema/mail";
import type { OutboxId } from "@avazal/schema/outbox";
import { Effect } from "effect";
import { undoFailure } from "./outbox-errors";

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
