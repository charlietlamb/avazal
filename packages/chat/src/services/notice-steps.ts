import { CHAT_EVENT_PAGE } from "@avazal/schema/chat/api/events";
import type { ChatFeedEvent, StoredChatEvent } from "@avazal/schema/chat/chat";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { Clock, Effect, Option, Ref } from "effect";
import {
  encodeNoticeCursor,
  type NoticeCursor,
} from "../domain/notices/notice-cursor";
import type { NoticeLog } from "../domain/notices/notice-log";
import { followSlack } from "../domain/notices/notice-rules";
import type { SentNotices } from "../ports/sent-notices";
import type { ChatEventsShape } from "../repositories/chat-events";
import type { ChatPreferencesStoreShape } from "../repositories/chat-preferences";
import type { Viewer } from "../repositories/db/viewer";
import type { NoticeReadsShape } from "../repositories/notices/notice-reads";
import { messageNotice, reminderNotice } from "./notice-build";

export interface NoticeEnvelope {
  readonly cursor: string;
  readonly notice: Notice;
}

export interface NoticeStepDeps {
  readonly cursor: Ref.Ref<NoticeCursor>;
  readonly events: ChatEventsShape;
  readonly log: NoticeLog;
  readonly preferences: ChatPreferencesStoreShape;
  readonly reads: NoticeReadsShape;
  readonly sent: Option.Option<SentNotices["Type"]>;
  readonly session: Session;
}

type Upserted = Extract<ChatFeedEvent, { _tag: "message.upserted" }>;
type StoredUpsert = StoredChatEvent & { readonly event: Upserted };

const MAX_PAGES = 10;

export const isUpsert = (stored: StoredChatEvent): stored is StoredUpsert =>
  stored.event._tag === "message.upserted";

export const eventsAfter = (
  events: ChatEventsShape,
  session: Session,
  viewer: Viewer,
  after: number
) =>
  Effect.iterate(
    {
      found: [] as readonly StoredChatEvent[],
      last: after,
      pages: 0,
      more: true,
    },
    {
      while: ({ more, pages }) => more && pages < MAX_PAGES,
      body: (state) =>
        events
          .list(session, toWorkspaceId(viewer.workspace.id), state.last)
          .pipe(
            Effect.map(
              Option.match({
                onNone: () => ({ ...state, more: false }),
                onSome: ({ events: batch, through }) => ({
                  found: [...state.found, ...batch],
                  last: through,
                  pages: state.pages + 1,
                  more: batch.length >= CHAT_EVENT_PAGE,
                }),
              })
            )
          ),
    }
  ).pipe(Effect.map(({ found, last }) => ({ found, last })));

const envelope = (
  deps: NoticeStepDeps,
  notice: Notice | null,
  cursor: NoticeCursor
): NoticeEnvelope[] =>
  notice === null || !deps.log.fresh(notice.id)
    ? []
    : [{ notice, cursor: encodeNoticeCursor(cursor) }];

export const messageNotices = (deps: NoticeStepDeps, viewer: Viewer) =>
  Effect.gen(function* () {
    const workspaceId = viewer.workspace.id;
    const at = yield* Ref.get(deps.cursor);
    const { found, last } = yield* eventsAfter(
      deps.events,
      deps.session,
      viewer,
      at.seqs[workspaceId] ?? viewer.workspace.eventSeq
    );
    yield* Ref.update(deps.cursor, (current) => ({
      ...current,
      seqs: { ...current.seqs, [workspaceId]: last },
    }));
    const upserts = found.filter(isUpsert);
    if (upserts.length === 0) {
      return [];
    }
    const [prefs, slack, dndUntil, now, loaded] = yield* Effect.all(
      [
        deps.preferences.get(deps.session),
        deps.reads.slackSettings(viewer),
        deps.reads.dndUntil(viewer),
        Clock.currentTimeMillis,
        deps.reads.messages(
          viewer,
          upserts.map((stored) => stored.event)
        ),
      ],
      { concurrency: "unbounded" }
    );
    const rules = {
      ...followSlack(prefs, slack),
      showPreview: prefs.showPreview,
      dndUntil,
      me: viewer.memberId,
      now: new Date(now),
    };
    return upserts.flatMap((stored) => {
      const match = loaded.find(
        (item) =>
          item.message.conversationId === stored.event.conversationId &&
          item.message.id === stored.event.messageId &&
          item.message.sentAt.getTime() > at.since
      );
      return envelope(
        deps,
        match === undefined ? null : messageNotice(workspaceId, match, rules),
        { ...at, seqs: { ...at.seqs, [workspaceId]: stored.seq } }
      );
    });
  }).pipe(Effect.withSpan("Notices.messages"));

export const reminderNotices = (
  deps: NoticeStepDeps,
  viewers: readonly Viewer[]
) =>
  Effect.gen(function* () {
    const at = yield* Ref.get(deps.cursor);
    const now = yield* Clock.currentTimeMillis;
    yield* Ref.update(deps.cursor, (current) => ({
      ...current,
      remindersAt: now,
    }));
    const prefs = yield* deps.preferences.get(deps.session);
    const due = yield* Effect.forEach(viewers, (viewer) =>
      Effect.map(
        deps.reads.reminders(viewer, new Date(at.remindersAt), new Date(now)),
        (items) =>
          items.map((item) => reminderNotice(viewer.workspace.id, item, prefs))
      )
    );
    const sent = yield* Option.match(deps.sent, {
      onNone: () => Effect.succeed([]),
      onSome: (port) =>
        port.between(
          deps.session,
          new Date(Math.max(at.since, at.remindersAt)),
          new Date(now)
        ),
    });
    const delivery = prefs.desktopNotifications ? "native" : "inApp";
    return [
      ...due.flat(),
      ...sent.map((notice): Notice => ({ ...notice, delivery })),
    ]
      .toSorted((a, b) => a.at.getTime() - b.at.getTime())
      .flatMap((notice) =>
        envelope(deps, notice, { ...at, remindersAt: notice.at.getTime() })
      );
  }).pipe(Effect.withSpan("Notices.reminders"));
