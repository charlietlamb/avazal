import type { ThreadAction } from "@avazal/schema/mail-ai";
import { Clock, Context, Effect, Layer } from "effect";
import { MailStore } from "../repositories/mail-store";
import { MailJobs } from "./mail-jobs";

export interface ThreadActionsShape {
  readonly apply: (
    organizationId: string,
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

    return ThreadActions.of({
      apply: (organizationId, threadId, action) =>
        Effect.gen(function* () {
          const applied = yield* store.applyThreadAction(
            organizationId,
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
          return true;
        }).pipe(
          Effect.withSpan("ThreadActions.apply"),
          Effect.annotateLogs({ organizationId, threadId, action })
        ),
    });
  })
);
