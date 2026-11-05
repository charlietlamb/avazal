import { DeliveryFailures } from "@avazal/deliverability/delivery-failures";
import { withDeliveryFailures } from "@avazal/deliverability/failure-view";
import { ImageLinks } from "@avazal/mail/image-links";
import { ThreadBodies } from "@avazal/mail/thread-bodies";
import type { ThreadDetail } from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import { Inbox } from "./inbox";

export interface ThreadViewShape {
  readonly open: (
    viewer: Session,
    threadId: string
  ) => Effect.Effect<ThreadDetail | undefined>;
}

export class ThreadView extends Context.Tag("@avazal/ai/ThreadView")<
  ThreadView,
  ThreadViewShape
>() {}

export const ThreadViewLive = Layer.effect(
  ThreadView,
  Effect.gen(function* () {
    const inbox = yield* Inbox;
    const bodies = yield* ThreadBodies;
    const failures = yield* DeliveryFailures;
    const links = yield* ImageLinks;

    const open = (viewer: Session, threadId: string) =>
      Effect.gen(function* () {
        yield* bodies.ensure(viewer, threadId);
        const detail = yield* inbox.thread(viewer, threadId);
        if (!detail) {
          return;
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
            html: message.html === null ? null : links.rewrite(message.html),
          })),
        };
      }).pipe(
        Effect.withSpan("ThreadView.open"),
        Effect.annotateLogs({ threadId })
      );

    return ThreadView.of({ open });
  })
);
