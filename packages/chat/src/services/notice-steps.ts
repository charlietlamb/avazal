import { CHAT_EVENT_PAGE } from "@avazal/schema/chat/api/events";
import type { ChatFeedEvent, StoredChatEvent } from "@avazal/schema/chat/chat";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import { kindsWithChannel } from "@avazal/schema/chat/notices/notice-settings";
import type { Session } from "@avazal/schema/principal";
import { Clock, Duration, Effect, Option, Ref } from "effect";
import {
  encodeNoticeCursor,
  type NoticeCursor,
} from "../domain/notices/notice-cursor";
import type { NoticeLog } from "../domain/notices/notice-log";
import { followSlack, routeFor } from "../domain/notices/notice-rules";
import { type TaskChanged, todoNoticeKind } from "../domain/notices/todo-rules";
import type { SentNotices } from "../ports/sent-notices";
import type { SlackClientPresence } from "../ports/slack-client-presence";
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

export interface NoticeEnvelope {
  readonly cursor: string;
  readonly notice: Notice;
}

export type NoticeFrame = NoticeEnvelope | { readonly cursor: string };

export const RESUME_LIMIT = CHAT_EVENT_PAGE;

export interface NoticeStepDeps {
  readonly claim: (notice: Notice) => Effect.Effect<boolean>;
  readonly cursor: Ref.Ref<NoticeCursor>;
  readonly events: ChatEventsShape;
  readonly log: NoticeLog;
  readonly preferences: ChatPreferencesStoreShape;
  readonly presence: Option.Option<SlackClientPresence["Type"]>;
  readonly reads: NoticeReadsShape;
  readonly sent: Option.Option<SentNotices["Type"]>;
  readonly session: Session;
}

type Upserted = Extract<ChatFeedEvent, { _tag: "message.upserted" }>;
type StoredUpsert = StoredChatEvent & { readonly event: Upserted };

const MAX_PAGES = 10;

type StoredTaskChange = StoredChatEvent & { readonly event: TaskChanged };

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

const claimed = (deps: NoticeStepDeps, envelopes: readonly NoticeEnvelope[]) =>
  Effect.filter(envelopes, ({ notice }) => deps.claim(notice));

const SLACK_OPEN_KINDS = kindsWithChannel("slackOpen");

const slackClientOpen = (
  deps: NoticeStepDeps,
  viewer: Viewer,
  notices: ChatPreferences["notices"]
) =>
  SLACK_OPEN_KINDS.every((kind) => notices[kind].slackOpen)
    ? Effect.succeed(false)
    : Option.match(deps.presence, {
        onNone: () => Effect.succeed(false),
        onSome: (presence) => presence.isOpen(viewer),
      });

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
      [
        upsertNotices(context, upserts, at.since),
        taskNotices(context, changes),
      ],
      { concurrency: "unbounded" }
    );
    return yield* claimed(
      deps,
      [...fromMessages, ...fromTasks]
        .toSorted((a, b) => a.seq - b.seq)
        .flatMap(({ notice, seq }) =>
          envelope(deps, notice, {
            ...at,
            seqs: { ...at.seqs, [workspaceId]: seq },
          })
        )
    );
  }).pipe(Effect.withSpan("Notices.messages"));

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
        const [slack, loaded, slackOpen] = yield* Effect.all(
          [
            deps.reads.slackSettings(viewer),
            deps.reads.messages(
              viewer,
              upserts.map((stored) => stored.event)
            ),
            slackClientOpen(deps, viewer, prefs.notices),
          ],
          { concurrency: "unbounded" }
        );
        const rules = {
          ...followSlack(prefs, slack),
          notices: prefs.notices,
          showPreview: prefs.showPreview,
          slackOpen,
          dndUntil,
          me: viewer.memberId,
          now,
        };
        return upserts.map((stored) => {
          const match = loaded.find(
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
      [...due.flat(), ...sent.flatMap((notice) => sentNotice(notice, prefs))]
        .toSorted((a, b) => a.at.getTime() - b.at.getTime())
        .flatMap((notice) =>
          envelope(deps, notice, { ...at, remindersAt: notice.at.getTime() })
        )
    );
  }).pipe(Effect.withSpan("Notices.reminders"));
