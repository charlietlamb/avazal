import { type ActingIdentity, reaches } from "@avazal/schema/agents/identity";
import type { AgentPrompt, InboxPage } from "@avazal/schema/agents/inbox";
import { toExternalId } from "@avazal/schema/chat/ids";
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
import { heardFrom, promptOf } from "../domain/agents/prompt-of";
import { ChatEvents } from "../repositories/chat-events";
import type { Viewer } from "../repositories/db/viewer";
import type { NoticeMessage } from "../repositories/notices/notice-messages";
import { NoticeReads } from "../repositories/notices/notice-reads";
import { ChatHints } from "./chat-hints";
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
  workspaceId,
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

    const promptsIn = (
      session: Session,
      target: ActingIdentity,
      viewer: Viewer,
      after: number,
      seen: ReadonlySet<string>
    ) =>
      Effect.gen(function* () {
        const { found, last } = yield* eventsAfter(
          events,
          session,
          viewer,
          after
        );
        const upserts = found.filter(isUpsert).map((stored) => stored.event);
        const loaded =
          upserts.length === 0 ? [] : yield* reads.messages(viewer, upserts);
        const prompts = loaded.flatMap((item) => {
          const heard =
            reaches(target.reach, item.message.conversationId) &&
            heardFrom(item.message, target.audience, viewer.memberId);
          const text = heard
            ? promptOf(item.message, item.facts.text, target.persona)
            : null;
          const prompt =
            text === null ? null : toPrompt(viewer.workspace.id, item, text);
          return prompt === null || seen.has(prompt.id) ? [] : [prompt];
        });
        return { workspaceId: viewer.workspace.id, prompts, last };
      });

    const scan = (
      session: Session,
      target: ActingIdentity,
      cursor: Option.Option<InboxCursor>
    ) =>
      Effect.gen(function* () {
        const viewers = yield* reads.viewers(session);
        const seen = Option.match(cursor, {
          onNone: () => [],
          onSome: (at) => at.seen,
        });
        const known = new Set(seen);
        const pages = yield* Effect.forEach(viewers, (viewer) =>
          promptsIn(session, target, viewer, seqOf(cursor, viewer), known)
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
