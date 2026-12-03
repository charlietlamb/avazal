import { CHAT_EVENT_PAGE } from "@avazal/schema/chat/api/events";
import type { ChatFeedEvent, StoredChatEvent } from "@avazal/schema/chat/chat";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import type {
  Notice,
  NoticeRetracted,
} from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { Clock, Duration, Effect, Option, Ref } from "effect";
import { messageKey } from "../domain/messages/message-key";
import {
  encodeNoticeCursor,
  type NoticeCursor,
} from "../domain/notices/notice-cursor";
import type { NoticeLog } from "../domain/notices/notice-log";
import { followSlack, routeFor } from "../domain/notices/notice-rules";
import { type TaskChanged, todoNoticeKind } from "../domain/notices/todo-rules";
import type { SentNotices } from "../ports/sent-notices";
import {
  type SlackClientPresence,
  slackPresenceForNotices,
} from "../ports/slack-client-presence";
import type { ChatEventsShape } from "../repositories/chat-events";
import type { ChatPreferencesStoreShape } from "../repositories/chat-preferences";
import type { Viewer } from "../repositories/db/viewer";
import type { NoticeReadsShape } from "../repositories/notices/notice-reads";
import {
  messageNotice,
  reminderNotice,
  sentNotice,
  todoNotice,
} from "./notice-build";

export interface NoticeEnvelope<A extends Notice | NoticeRetracted = Notice> {
  readonly cursor: string;
  readonly notice: A;
}

export type NoticeFrame =
  | NoticeEnvelope<Notice | NoticeRetracted>
  | { readonly cursor: string };

export const RESUME_LIMIT = CHAT_EVENT_PAGE;

export interface NoticeStepDeps {
  readonly claim: (
    notice: Notice,
    prefs: ChatPreferences
  ) => Effect.Effect<boolean>;
  readonly cursor: Ref.Ref<NoticeCursor>;
  readonly delivered: NoticeLog;
  readonly events: ChatEventsShape;
  readonly log: NoticeLog;
  readonly mentioned: (
    ids: readonly string[]
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly preferences: ChatPreferencesStoreShape;
  readonly presence: Option.Option<SlackClientPresence["Type"]>;
  readonly reads: NoticeReadsShape;
  readonly retract: (id: string) => Effect.Effect<boolean>;
  readonly retracted: NoticeLog;
  readonly sent: Option.Option<SentNotices["Type"]>;
  readonly session: Session;
}

type Upserted = Extract<ChatFeedEvent, { _tag: "message.upserted" }>;
type StoredUpsert = StoredChatEvent & { readonly event: Upserted };

const MAX_PAGES = 10;

type StoredTaskChange = StoredChatEvent & { readonly event: TaskChanged };

type Deleted = Extract<ChatFeedEvent, { _tag: "message.deleted" }>;
type StoredDeletion = StoredChatEvent & { readonly event: Deleted };

const isDeletion = (stored: StoredChatEvent): stored is StoredDeletion =>
  stored.event._tag === "message.deleted";

export const isUpsert = (stored: StoredChatEvent): stored is StoredUpsert =>
  stored.event._tag === "message.upserted";

const isTaskChange = (stored: StoredChatEvent): stored is StoredTaskChange =>
  stored.event._tag === "task.changed";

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

const claimed = <A extends { readonly notice: Notice }>(
  deps: NoticeStepDeps,
  prefs: ChatPreferences,
  items: readonly A[]
) =>
  Effect.filter(items, ({ notice }) =>
    Effect.tap(deps.claim(notice, prefs), (won) =>
      Effect.sync(() => {
        if (won) {
          deps.delivered.fresh(notice.id);
        }
      })
    )
  );

type StoredMessageEvent = StoredDeletion | StoredUpsert;

const keyOf = ({ event }: StoredMessageEvent) =>
  messageKey(event.conversationId, event.messageId);

const unmentioned = (
  deps: NoticeStepDeps,
  viewer: Viewer,
  upserts: readonly StoredUpsert[]
) => {
  if (upserts.length === 0) {
    return Effect.succeed([]);
  }
  return Effect.gen(function* () {
    const mentioned = yield* deps.mentioned(upserts.map(keyOf));
    const edited = upserts.filter((stored) => mentioned.has(keyOf(stored)));
    if (edited.length === 0) {
      return [];
    }
    const loaded = yield* deps.reads.messages(
      viewer,
      edited.map((stored) => stored.event)
    );
    const removed = new Set(
      loaded.flatMap(({ message, facts }) =>
        facts.edited && facts.mention === null
          ? [messageKey(message.conversationId, message.id)]
          : []
      )
    );
    return edited.filter((stored) => removed.has(keyOf(stored)));
  });
};

export const messageNotices = (deps: NoticeStepDeps, viewer: Viewer) =>
  Effect.gen(function* () {
    const workspaceId = viewer.workspace.id;
    const at = yield* Ref.get(deps.cursor);
    const head = viewer.workspace.eventSeq;
    const resumed = at.seqs[workspaceId] ?? head;
    const behind = head - resumed;
    if (behind > RESUME_LIMIT) {
      yield* Effect.logInfo("notice resume too far behind, resynced").pipe(
        Effect.annotateLogs({ workspaceId, behind })
      );
    }
    const { found, last } = yield* eventsAfter(
      deps.events,
      deps.session,
      viewer,
      Math.max(resumed, head - RESUME_LIMIT)
    );
    yield* Ref.update(deps.cursor, (current) => ({
      ...current,
      seqs: { ...current.seqs, [workspaceId]: last },
    }));
    const atSeq = (seq: number) => ({
      ...at,
      seqs: { ...at.seqs, [workspaceId]: seq },
    });
    const gone: readonly StoredMessageEvent[] = [
      ...found.filter(isDeletion),
      ...(yield* unmentioned(deps, viewer, found.filter(isUpsert))),
    ];
    const retractions = (yield* Effect.forEach(gone, (stored) =>
      Effect.gen(function* () {
        const id = keyOf(stored);
        const known = yield* deps.retract(id);
        const delivered = deps.delivered.take(id);
        return (known || delivered) && deps.retracted.fresh(id)
          ? [
              {
                seq: stored.seq,
                notice: { _tag: "NoticeRetracted", id } as const,
                cursor: encodeNoticeCursor(atSeq(stored.seq)),
              },
            ]
          : [];
      })
    )).flat();
    const notices = yield* freshNotices(deps, viewer, found, at.since, atSeq);
    return [...retractions, ...notices]
      .toSorted((a, b) => a.seq - b.seq)
      .map(
        ({ notice, cursor }): NoticeEnvelope<Notice | NoticeRetracted> => ({
          notice,
          cursor,
        })
      );
  }).pipe(Effect.withSpan("Notices.messages"));

const freshNotices = (
  deps: NoticeStepDeps,
  viewer: Viewer,
  found: readonly StoredChatEvent[],
  since: number,
  atSeq: (seq: number) => NoticeCursor
) =>
  Effect.gen(function* () {
    const upserts = found.filter(isUpsert);
    const changes = found.filter(isTaskChange);
    if (upserts.length === 0 && changes.length === 0) {
      return [];
    }
    const [prefs, dndUntil, now] = yield* Effect.all(
      [
        deps.preferences.get(deps.session),
        deps.reads.dndUntil(viewer),
        Clock.currentTimeMillis,
      ],
      { concurrency: "unbounded" }
    );
    if (dndUntil !== null && dndUntil.getTime() > now) {
      return [];
    }
    const context = { deps, viewer, prefs, dndUntil, now: new Date(now) };
    const [fromMessages, fromTasks] = yield* Effect.all(
      [upsertNotices(context, upserts, since), taskNotices(context, changes)],
      { concurrency: "unbounded" }
    );
    return yield* claimed(
      deps,
      prefs,
      [...fromMessages, ...fromTasks].flatMap(({ notice, seq }) =>
        envelope(deps, notice, atSeq(seq)).map((item) => ({ ...item, seq }))
      )
    );
  });

interface StepContext {
  readonly deps: NoticeStepDeps;
  readonly dndUntil: Date | null;
  readonly now: Date;
  readonly prefs: ChatPreferences;
  readonly viewer: Viewer;
}

interface Sequenced {
  readonly notice: Notice | null;
  readonly seq: number;
}

const LIVE_LAG = Duration.toMillis("30 seconds");
const MAX_AGE = Duration.toMillis("2 minutes");

const arrivedLive = (
  sent: number,
  stored: StoredChatEvent,
  now: Date,
  since: number
) =>
  sent > since &&
  stored.createdAt.getTime() - sent <= LIVE_LAG &&
  now.getTime() - sent <= MAX_AGE;

const upsertNotices = (
  { deps, viewer, prefs, dndUntil, now }: StepContext,
  upserts: readonly StoredUpsert[],
  since: number
): Effect.Effect<readonly Sequenced[]> =>
  upserts.length === 0
    ? Effect.succeed([])
    : Effect.gen(function* () {
        const [slack, messages] = yield* Effect.all(
          [
            deps.reads.slackSettings(viewer),
            deps.reads.messages(
              viewer,
              upserts.map((stored) => stored.event)
            ),
          ],
          { concurrency: "unbounded" }
        );
        const presence = yield* slackPresenceForNotices(
          deps.presence,
          viewer,
          prefs.notices,
          messages
        );
        const rules = {
          ...followSlack(prefs, slack),
          notices: prefs.notices,
          showPreview: prefs.showPreview,
          ...presence,
          dndUntil,
          me: viewer.memberId,
          now,
        };
        return upserts.map((stored) => {
          const match = messages.find(
            (item) =>
              item.message.conversationId === stored.event.conversationId &&
              item.message.id === stored.event.messageId &&
              arrivedLive(item.message.sentAt.getTime(), stored, now, since)
          );
          return {
            seq: stored.seq,
            notice:
              match === undefined
                ? null
                : messageNotice(viewer.workspace.id, match, rules),
          };
        });
      });

const taskNotices = (
  { deps, viewer, prefs }: StepContext,
  changes: readonly StoredTaskChange[]
): Effect.Effect<readonly Sequenced[]> =>
  changes.length === 0
    ? Effect.succeed([])
    : Effect.map(
        deps.reads.todos(
          viewer,
          changes.map((stored) => stored.event)
        ),
        (todos) =>
          changes.map((stored) => {
            const todo = todos.find((found) => found.change === stored.event);
            const kind =
              todo === undefined
                ? null
                : todoNoticeKind(stored.event, viewer.memberId, todo.onMyList);
            const route = kind === null ? null : routeFor(kind, prefs, false);
            return {
              seq: stored.seq,
              notice:
                todo === undefined || kind === null || route === null
                  ? null
                  : todoNotice(
                      viewer.workspace.id,
                      todo,
                      kind,
                      route,
                      stored.seq,
                      stored.createdAt
                    ),
            };
          })
      );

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
    const reminderRoute = routeFor("reminder", prefs, false);
    const due = yield* Effect.forEach(viewers, (viewer) =>
      Effect.map(
        deps.reads.reminders(viewer, new Date(at.remindersAt), new Date(now)),
        (items) =>
          reminderRoute === null
            ? []
            : items.map((item) =>
                reminderNotice(viewer.workspace.id, item, reminderRoute)
              )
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
    return yield* claimed(
      deps,
      prefs,
      [...due.flat(), ...sent.flatMap((notice) => sentNotice(notice, prefs))]
        .toSorted((a, b) => a.at.getTime() - b.at.getTime())
        .flatMap((notice) =>
          envelope(deps, notice, { ...at, remindersAt: notice.at.getTime() })
        )
    );
  }).pipe(Effect.withSpan("Notices.reminders"));
