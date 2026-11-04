import { Inbox } from "@avazal/ai/inbox";
import { DeliveryFailures } from "@avazal/deliverability/delivery-failures";
import { withDeliveryFailures } from "@avazal/deliverability/failure-view";
import { ImageLinks } from "@avazal/mail/image-links";
import { ThreadActions } from "@avazal/mail/thread-actions";
import { ThreadBodies } from "@avazal/mail/thread-bodies";
import { AvazalApi } from "@avazal/schema/avazal-api";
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
      const bodies = yield* ThreadBodies;
      const actions = yield* ThreadActions;
      const failures = yield* DeliveryFailures;
      const links = yield* ImageLinks;

      return handlers
        .handle("threads", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            inbox.page(member, {
              tab: urlParams.tab,
              label: urlParams.label,
              folder: urlParams.folder,
              limit: Math.min(urlParams.limit, MAX_THREADS),
            })
          ).pipe(Effect.withSpan("InboxApi.threads"))
        )
        .handle("thread", ({ path }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            yield* bodies.ensure(member, path.threadId);
            const detail = yield* inbox.thread(member, path.threadId);
            if (!detail) {
              return yield* new HttpApiError.NotFound();
            }
            const failed = yield* failures.forSentMessages(
              detail.messages
                .filter((message) => message.fromOwner)
                .map((message) => message.id)
            );
            const shown = withDeliveryFailures(detail, failed);
            return {
              ...shown,
              messages: shown.messages.map((message) => ({
                ...message,
                html:
                  message.html === null ? null : links.rewrite(message.html),
              })),
            };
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
