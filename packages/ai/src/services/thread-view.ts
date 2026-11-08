import { withDeliveryFailures } from "@avazal/deliverability/domain/failure-view";
import { DeliveryFailures } from "@avazal/deliverability/repositories/delivery-failures";
import { ImageLinks } from "@avazal/mail/services/media/image-links";
import { ThreadBodies } from "@avazal/mail/services/threads/thread-bodies";
import type { ThreadDetail } from "@avazal/schema/mail/ai";
import type { Session } from "@avazal/schema/principal";
import { Array as Arr, Context, Effect, Layer } from "effect";
import { Inbox } from "./inbox";

const OPEN_MANY_CONCURRENCY = 4;

export interface ThreadViewShape {
  readonly open: (
    viewer: Session,
    threadId: string
  ) => Effect.Effect<ThreadDetail | undefined>;
  readonly openMany: (
    viewer: Session,
    threadIds: readonly string[]
  ) => Effect.Effect<readonly ThreadDetail[]>;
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

    const openMany = (viewer: Session, threadIds: readonly string[]) =>
      Effect.forEach(Arr.dedupe(threadIds), (id) => open(viewer, id), {
        concurrency: OPEN_MANY_CONCURRENCY,
      }).pipe(
        Effect.map(Arr.filter((detail) => detail !== undefined)),
        Effect.withSpan("ThreadView.openMany"),
        Effect.annotateLogs({ threads: threadIds.length })
      );

    return ThreadView.of({ open, openMany });
  })
);
