import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import type { SlackNotificationSettings } from "@avazal/schema/chat/sidebar/slack-sidebar";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Effect, Layer, Option } from "effect";
import type { TaskChanged } from "../../domain/notices/todo-rules";
import type { Viewer } from "../db/viewer";
import {
  ChatSidebarStore,
  ChatSidebarStoreLive,
} from "../sidebar/chat-sidebar-store";
import { dndUntilOf, type MessageRef } from "./notice-lookups";
import { loadNoticeMessages, type NoticeMessage } from "./notice-messages";
import {
  type DueReminder,
  dueReminders,
  nextReminderAt,
  viewersFor,
} from "./notice-reminders";
import { loadNoticeTodos, type NoticeTodo } from "./notice-todos";

export interface NoticeReadsShape {
  readonly dndUntil: (viewer: Viewer) => Effect.Effect<Date | null>;
  readonly messages: (
    viewer: Viewer,
    refs: readonly MessageRef[]
  ) => Effect.Effect<readonly NoticeMessage[]>;
  readonly nextReminder: (
    viewers: readonly Viewer[],
    after: Date
  ) => Effect.Effect<Option.Option<Date>>;
  readonly reminders: (
    viewer: Viewer,
    after: Date,
    now: Date
  ) => Effect.Effect<readonly DueReminder[]>;
  readonly slackSettings: (
    viewer: Viewer
  ) => Effect.Effect<Option.Option<SlackNotificationSettings>>;
  readonly todos: (
    viewer: Viewer,
    changes: readonly TaskChanged[]
  ) => Effect.Effect<readonly NoticeTodo[]>;
  readonly viewers: (session: Session) => Effect.Effect<readonly Viewer[]>;
}

export class NoticeReads extends Context.Tag("@avazal/chat/NoticeReads")<
  NoticeReads,
  NoticeReadsShape
>() {}

export const NoticeReadsLive = Layer.effect(
  NoticeReads,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const sidebar = yield* ChatSidebarStore;
    return NoticeReads.of({
      slackSettings: (viewer) =>
        sidebar
          .snapshot(viewer.accountId)
          .pipe(
            Effect.map(
              Option.flatMap((snapshot) =>
                Option.fromNullable(snapshot.notifications)
              )
            )
          ),
      dndUntil: (viewer) =>
        Clock.currentTimeMillis.pipe(
          Effect.flatMap((now) =>
            Effect.promise(() => dndUntilOf(db, viewer, new Date(now)))
          ),
          Effect.withSpan("NoticeReads.dndUntil")
        ),
      messages: (viewer, refs) =>
        loadNoticeMessages(db, sealed, viewer, refs).pipe(
          Effect.withSpan("NoticeReads.messages")
        ),
      nextReminder: (viewers, after) =>
        Effect.promise(() => nextReminderAt(db, viewers, after)).pipe(
          Effect.map(Option.fromNullable),
          Effect.withSpan("NoticeReads.nextReminder")
        ),
      reminders: (viewer, after, now) =>
        dueReminders(db, sealed, viewer, after, now).pipe(
          Effect.withSpan("NoticeReads.reminders")
        ),
      todos: (viewer, changes) => loadNoticeTodos(db, sealed, viewer, changes),
      viewers: (session) =>
        Effect.promise(() => viewersFor(db, session)).pipe(
          Effect.withSpan("NoticeReads.viewers")
        ),
    });
  })
).pipe(Layer.provide(ChatSidebarStoreLive));
