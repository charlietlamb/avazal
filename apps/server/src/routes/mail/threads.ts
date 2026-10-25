import { Inbox } from "@avazal/ai/inbox";
import { DeliveryFailures } from "@avazal/deliverability/delivery-failures";
import { withDeliveryFailures } from "@avazal/deliverability/failure-view";
import { ImageLinks } from "@avazal/mail/image-links";
import { ThreadActions } from "@avazal/mail/thread-actions";
import { ThreadBodies } from "@avazal/mail/thread-bodies";
import type {
  Folder,
  InboxTab,
  SenderOverrideRequest,
  SmartLabelId,
  ThreadActionRequest,
} from "@avazal/schema/mail-ai";
import { CurrentSession } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

const MAX_THREADS = 500;

interface ThreadsRequest {
  readonly urlParams: {
    readonly folder?: Folder | undefined;
    readonly label?: SmartLabelId | undefined;
    readonly limit: number;
    readonly tab: InboxTab;
  };
}

export const listThreads = ({ urlParams }: ThreadsRequest) =>
  Effect.gen(function* () {
    return yield* (yield* Inbox).page(yield* CurrentSession, {
      tab: urlParams.tab,
      label: urlParams.label,
      folder: urlParams.folder,
      limit: Math.min(Math.max(urlParams.limit, 1), MAX_THREADS),
    });
  }).pipe(Effect.withSpan("InboxApi.threads"));

interface ThreadRequest {
  readonly path: { readonly threadId: string };
}

export const getThread = ({ path }: ThreadRequest) =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    yield* (yield* ThreadBodies).ensure(session, path.threadId);
    const detail = yield* (yield* Inbox)
      .thread(session, path.threadId)
      .pipe(Effect.orDie);
    if (!detail) {
      return yield* new HttpApiError.NotFound();
    }
    const failures = yield* (yield* DeliveryFailures).forSentMessages(
      detail.messages
        .filter((message) => message.fromOwner)
        .map((message) => message.id)
    );
    const links = yield* ImageLinks;
    const shown = withDeliveryFailures(detail, failures);
    return {
      ...shown,
      messages: shown.messages.map((message) => ({
        ...message,
        html: message.html === null ? null : links.rewrite(message.html),
      })),
    };
  }).pipe(
    Effect.withSpan("InboxApi.thread"),
    Effect.annotateLogs({ threadId: path.threadId })
  );

interface ThreadActionCall extends ThreadRequest {
  readonly payload: ThreadActionRequest;
}

export const actOnThread = ({ path, payload }: ThreadActionCall) =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const found = yield* (yield* ThreadActions).apply(
      session,
      path.threadId,
      payload.action
    );
    if (!found) {
      return yield* new HttpApiError.NotFound();
    }
  }).pipe(
    Effect.withSpan("InboxApi.act"),
    Effect.annotateLogs({ threadId: path.threadId, action: payload.action })
  );

interface SenderOverrideCall {
  readonly path: { readonly email: string };
  readonly payload: SenderOverrideRequest;
}

export const setSenderOverride = ({ path, payload }: SenderOverrideCall) =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const saved = yield* (yield* Inbox)
      .setSenderOverride(session, path.email, payload)
      .pipe(Effect.orDie);
    if (!saved) {
      return yield* new HttpApiError.NotFound();
    }
  }).pipe(
    Effect.withSpan("InboxApi.senderOverride"),
    Effect.annotateLogs({ accountId: payload.accountId })
  );
