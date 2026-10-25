import type { ThreadAction } from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Effect, Layer } from "effect";
import { ReadyMessages } from "../ports/ready-messages";
import { MailStore } from "../repositories/mail-store";
import { notifyReady } from "./hydrate-messages";
import { MailJobs } from "./mail-jobs";

export interface ThreadActionsShape {
  readonly apply: (
    viewer: Session,
    threadId: string,
    action: ThreadAction
  ) => Effect.Effect<boolean>;
}

export class ThreadActions extends Context.Tag("@avazal/mail/ThreadActions")<
  ThreadActions,
  ThreadActionsShape
>() {}

export const ThreadActionsLive = Layer.effect(
  ThreadActions,
  Effect.gen(function* () {
    const store = yield* MailStore;
    const jobs = yield* MailJobs;
    const ready = yield* ReadyMessages;

    return ThreadActions.of({
      apply: (viewer, threadId, action) =>
        Effect.gen(function* () {
          const applied = yield* store.applyThreadAction(
            viewer,
            threadId,
            action,
            new Date(yield* Clock.currentTimeMillis)
          );
          if (applied === undefined) {
            return false;
          }
          if (applied.needsPush) {
            yield* jobs
              .enqueue({ _tag: "PushChanges", accountId: applied.accountId })
              .pipe(
                Effect.catchAll((error) =>
                  Effect.logWarning(
                    "push enqueue failed, sweep will retry"
                  ).pipe(Effect.annotateLogs({ reason: error.reason }))
                )
              );
          }
          yield* notifyReady(applied.accountId, applied.ready, "realtime").pipe(
            Effect.provideService(ReadyMessages, ready)
          );
          return true;
        }).pipe(
          Effect.withSpan("ThreadActions.apply"),
          Effect.annotateLogs({
            organizationId: viewer.organizationId,
            threadId,
            action,
          })
        ),
    });
  })
);
