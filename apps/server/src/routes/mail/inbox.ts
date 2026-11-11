import { Inbox } from "@avazal/ai/services/inbox";
import { ThreadView } from "@avazal/ai/services/thread-view";
import { ThreadActions } from "@avazal/mail/services/threads/thread-actions";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";

const MAX_THREADS = 500;

export const InboxApiLive = HttpApiBuilder.group(
  AvazalApi,
  "inbox",
  (handlers) =>
    Effect.gen(function* () {
      const inbox = yield* Inbox;
      const threadView = yield* ThreadView;
      const actions = yield* ThreadActions;

      return handlers
        .handle("threads", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            inbox.page(member, {
              tab: urlParams.tab,
              label: urlParams.label,
              folder: urlParams.folder,
              limit: Math.min(urlParams.limit, MAX_THREADS),
              after: urlParams.after,
            })
          ).pipe(Effect.withSpan("InboxApi.threads"))
        )
        .handle("threadDetails", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            threadView.openMany(member, urlParams.ids)
          ).pipe(Effect.withSpan("InboxApi.threadDetails"))
        )
        .handle("thread", ({ path }) =>
          Effect.gen(function* () {
            const detail = yield* threadView.open(
              yield* CurrentMember,
              path.threadId
            );
            if (!detail) {
              return yield* new HttpApiError.NotFound();
            }
            return detail;
          }).pipe(
            Effect.withSpan("InboxApi.thread"),
            Effect.annotateLogs({ threadId: path.threadId })
          )
        )
        .handle("act", ({ path, payload }) =>
          Effect.gen(function* () {
            const applied = yield* actions.apply(
              yield* CurrentMember,
              path.threadId,
              payload.action
            );
            if (!applied) {
              return yield* new HttpApiError.NotFound();
            }
          }).pipe(
            Effect.withSpan("InboxApi.act"),
            Effect.annotateLogs({
              threadId: path.threadId,
              action: payload.action,
            })
          )
        )
        .handle("senderOverride", ({ path, payload }) =>
          Effect.gen(function* () {
            const saved = yield* inbox
              .setSenderOverride(yield* CurrentMember, path.email, payload)
              .pipe(Effect.orDie);
            if (!saved) {
              return yield* new HttpApiError.NotFound();
            }
          }).pipe(
            Effect.withSpan("InboxApi.senderOverride"),
            Effect.annotateLogs({ accountId: payload.accountId })
          )
        );
    })
);
