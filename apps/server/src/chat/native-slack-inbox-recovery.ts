import { TriggerDispatch } from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Cause, Effect, Option } from "effect";
import { NativeSlackInboxStore } from "../repositories/native-slack-inbox-store";
import { isKeyDestroyed } from "../worker/key-defect";

const retryLater = (message: string) =>
  Effect.catchAllCause((cause) =>
    Cause.isInterruptedOnly(cause)
      ? Effect.interrupt
      : Effect.logWarning(message)
  );

export const makeNativeSlackInboxRecovery = Effect.gen(function* () {
  const inbox = yield* NativeSlackInboxStore;
  const ingest = yield* ChatIngest;
  const dispatch = yield* TriggerDispatch;

  return Effect.gen(function* () {
    const pending = yield* inbox.claim();
    yield* Effect.forEach(
      pending,
      (row) =>
        Effect.gen(function* () {
          const { leaseUntil } = row;
          if (row.payload === null || leaseUntil === null) {
            return;
          }
          const payload = yield* inbox.open(row, row.payload);
          if (Option.isSome(payload)) {
            const { rawBody, selections } = payload.value;
            yield* ingest.processPersisted(
              row.workspaceId,
              "slack",
              row.deliveryId,
              rawBody
            );
            let settled = true;
            for (const { event, revision, triggerId } of selections) {
              const accepted = yield* dispatch.fire(
                triggerId,
                {
                  _tag: "Matched",
                  conversationId: event.conversationId,
                  messageId: event.messageId,
                  threadId: event.threadRootId,
                },
                revision,
                event
              );
              settled = settled && accepted;
            }
            if (!settled) {
              yield* Effect.logWarning("Slack inbox admission will retry");
              return;
            }
          }
          yield* inbox.complete(row, leaseUntil);
        }).pipe(
          Effect.catchSomeDefect((defect) =>
            isKeyDestroyed(defect) && row.leaseUntil !== null
              ? Option.some(inbox.complete(row, row.leaseUntil))
              : Option.none()
          ),
          Effect.timeout("25 seconds"),
          Effect.annotateLogs({
            workspaceId: row.workspaceId,
            deliveryId: row.deliveryId,
          }),
          retryLater("Slack inbox delivery will retry")
        ),
      { concurrency: 4, discard: true }
    );
  }).pipe(
    Effect.withSpan("NativeSlackInbox.recover"),
    retryLater("Slack inbox scan will retry")
  );
});
