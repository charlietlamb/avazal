import { type ActingIdentity, reaches } from "@avazal/schema/agents/identity";
import { AgentPrompt, type InboxPage } from "@avazal/schema/agents/inbox";
import type { RoutableIdentity } from "@avazal/schema/agents/route";
import { type ExternalId, toExternalId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import {
  Context,
  type Duration,
  Effect,
  Layer,
  Option,
  type Scope,
  Stream,
} from "effect";
import {
  decodeInboxCursor,
  encodeInboxCursor,
  type InboxCursor,
  remember,
} from "../domain/agents/inbox-cursor";
import { heardFrom } from "../domain/agents/route-of";
import { ChatEvents } from "../repositories/chat-events";
import type { Viewer } from "../repositories/db/viewer";
import type { NoticeMessage } from "../repositories/notices/notice-messages";
import { NoticeReads } from "../repositories/notices/notice-reads";
import { ChatHints } from "./chat-hints";
import { makeIdentityRoutes } from "./identity-routes";
import { eventsAfter, isUpsert } from "./notice-steps";

export interface AgentInboxShape {
  readonly next: (
    session: Session,
    target: ActingIdentity,
    cursor: string | undefined,
    wait: Duration.Duration
  ) => Effect.Effect<InboxPage, never, Scope.Scope>;
}

export class AgentInbox extends Context.Tag("@avazal/chat/AgentInbox")<
  AgentInbox,
  AgentInboxShape
>() {}

interface Listener {
  readonly identities: readonly RoutableIdentity[];
  readonly session: Session;
  readonly target: ActingIdentity;
}

const seqOf = (cursor: Option.Option<InboxCursor>, viewer: Viewer) =>
  Option.match(cursor, {
    onNone: () => viewer.workspace.eventSeq,
    onSome: (at) => at.seqs[viewer.workspace.id] ?? viewer.workspace.eventSeq,
  });

const toPrompt = (
  workspaceId: string,
  found: NoticeMessage,
  text: string
): AgentPrompt => ({
  id: `${found.message.conversationId}:${found.message.id}`,
  workspaceId: AgentPrompt.fields.workspaceId.make(workspaceId),
  conversationId: found.message.conversationId,
  messageId: found.message.id,
  threadRootId: toExternalId(found.message.thread?.rootId ?? found.message.id),
  author: found.author,
  place: found.place,
  text,
  at: found.message.sentAt,
});

export const AgentInboxLive = Layer.effect(
  AgentInbox,
  Effect.gen(function* () {
    const reads = yield* NoticeReads;
    const events = yield* ChatEvents;
    const hints = yield* ChatHints;
    const routes = yield* makeIdentityRoutes;

    const promptOf = (
      listener: Listener,
      viewer: Viewer,
      botUserId: ExternalId | null,
      item: NoticeMessage
    ) =>
      Effect.gen(function* () {
        const { message, conversation } = item;
        const { target } = listener;
        if (
          !(
            reaches(target.reach, message.conversationId) &&
            heardFrom(message, target.audience, viewer.memberId)
          )
        ) {
          return Option.none<AgentPrompt>();
        }
        const route = yield* routes.route({
          organizationId: listener.session.organizationId,
          conversation: { ...conversation, id: message.conversationId },
          message,
          identities: listener.identities,
          botUserId,
        });
        return route._tag === "Wake" &&
          route.identityId === target.persona.identityId
          ? Option.some(toPrompt(viewer.workspace.id, item, route.prompt))
          : Option.none<AgentPrompt>();
      });

    const promptsIn = (
      listener: Listener,
      viewer: Viewer,
      after: number,
      seen: ReadonlySet<string>
    ) =>
      Effect.gen(function* () {
        const { found, last } = yield* eventsAfter(
          events,
          listener.session,
          viewer,
          after
        );
        const upserts = found.filter(isUpsert).map((stored) => stored.event);
        const loaded =
          upserts.length === 0 ? [] : yield* reads.messages(viewer, upserts);
        const botUserId =
          loaded.length === 0
            ? null
            : yield* routes.botUserOf(viewer.workspace.id);
        const prompts = yield* Effect.forEach(loaded, (item) =>
          promptOf(listener, viewer, botUserId, item)
        );
        return {
          workspaceId: viewer.workspace.id,
          prompts: prompts
            .flatMap(Option.toArray)
            .filter((prompt) => !seen.has(prompt.id)),
          last,
        };
      });

    const scan = (
      session: Session,
      target: ActingIdentity,
      cursor: Option.Option<InboxCursor>
    ) =>
      Effect.gen(function* () {
        const viewers = yield* reads.viewers(session);
        const listener = {
          session,
          target,
          identities: yield* routes.identities(session.organizationId),
        };
        const seen = Option.match(cursor, {
          onNone: () => [],
          onSome: (at) => at.seen,
        });
        const known = new Set(seen);
        const pages = yield* Effect.forEach(viewers, (viewer) =>
          promptsIn(listener, viewer, seqOf(cursor, viewer), known)
        );
        const seqs = Object.fromEntries(
          pages.map((page) => [page.workspaceId, page.last])
        );
        const prompts = pages.flatMap((page) => page.prompts);
        return {
          prompts,
          cursor: {
            seqs,
            seen: remember(
              seen,
              prompts.map((prompt) => prompt.id)
            ),
          },
        };
      });

    const next = Effect.fn("AgentInbox.next")(function* (
      session: Session,
      target: ActingIdentity,
      cursor: string | undefined,
      wait: Duration.Duration
    ) {
      const signals = yield* hints.subscribe(session.organizationId);
      const first = yield* scan(session, target, decodeInboxCursor(cursor));
      if (first.prompts.length > 0) {
        return { ...first, cursor: encodeInboxCursor(first.cursor) };
      }
      yield* Stream.runHead(signals).pipe(Effect.timeoutOption(wait));
      const later = yield* scan(session, target, Option.some(first.cursor));
      return { ...later, cursor: encodeInboxCursor(later.cursor) };
    });

    return AgentInbox.of({ next });
  })
);
