import { Tracking } from "@avazal/ambient/services/assistant/tracking";
import { viewerOf } from "@avazal/chat/repositories/db/viewer";
import { Database } from "@avazal/db/client";
import type { ChatMessageRef } from "@avazal/schema/ambient/effects";
import { TrackingNotFound } from "@avazal/schema/assistant/tracking";
import type { Member } from "@avazal/schema/principal";
import { Effect } from "effect";

export const notTracked = () =>
  new TrackingNotFound({ message: "Nothing is tracked on that message yet." });

export const claimAsk = (
  actor: Member,
  ref: ChatMessageRef,
  options: { readonly signal: boolean }
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const viewer = yield* Effect.promise(() =>
      viewerOf(
        db,
        { organizationId: actor.organizationId, userId: actor.userId },
        ref.conversationId
      )
    );
    if (viewer === undefined) {
      return yield* notTracked();
    }
    const tracking = yield* Tracking;
    return yield* tracking.claim(
      actor,
      { source: "chat", conversationId: ref.conversationId, id: ref.messageId },
      options
    );
  }).pipe(
    Effect.withSpan("Assistant.claimAsk"),
    Effect.annotateLogs({
      conversationId: ref.conversationId,
      messageId: ref.messageId,
    })
  );
