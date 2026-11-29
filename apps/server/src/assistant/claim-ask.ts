import {
  Tracking,
  type TrackingLink,
} from "@avazal/ambient/services/assistant/tracking";
import { viewerOf } from "@avazal/chat/repositories/db/viewer";
import { Database } from "@avazal/db/client";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { ChatMessageRef } from "@avazal/schema/ambient/effects";
import { TrackingNotFound } from "@avazal/schema/assistant/tracking";
import type { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import type { Member } from "@avazal/schema/principal";
import { Effect, type Option } from "effect";

export const notTracked = () =>
  new TrackingNotFound({ message: "Nothing is tracked on that message yet." });

export const asViewer = <A, E, R>(
  actor: Member,
  ref: ChatMessageRef,
  verb: (ref: MessageRef) => Effect.Effect<A, E, R>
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
    return yield* verb({
      source: "chat",
      conversationId: ref.conversationId,
      id: ref.messageId,
    });
  }).pipe(
    Effect.annotateLogs({
      conversationId: ref.conversationId,
      messageId: ref.messageId,
    })
  );

export const claimAsk = (
  actor: Member,
  ref: ChatMessageRef,
  options: { readonly signal: boolean }
) =>
  asViewer(actor, ref, (message) =>
    Effect.flatMap(Tracking, (tracking) =>
      tracking.claim(actor, message, options)
    )
  ).pipe(Effect.withSpan("Assistant.claimAsk"));

export const linkAsk = (
  actor: Member,
  ref: ChatMessageRef,
  link: TrackingLink
) =>
  asViewer(actor, ref, (message) =>
    Effect.flatMap(Tracking, (tracking) => tracking.link(actor, message, link))
  ).pipe(Effect.withSpan("Assistant.linkAsk"));

export const startAsk = (
  actor: Member,
  ref: ChatMessageRef,
  agent: Option.Option<DefaultAgent>
) =>
  asViewer(actor, ref, (message) =>
    Effect.flatMap(Tracking, (tracking) =>
      tracking.startRun(actor, message, agent)
    )
  ).pipe(Effect.withSpan("Assistant.startAsk"));
