import { Database } from "@avazal/db/client";
import type { Session } from "@avazal/schema/principal";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  PubSub,
  Queue,
  Ref,
  type Scope,
  Stream,
} from "effect";
import {
  encodeNoticeCursor,
  freshCursor,
  type NoticeCursor,
} from "../domain/notices/notice-cursor";
import { makeNoticeLog } from "../domain/notices/notice-log";
import { SentNotices } from "../ports/sent-notices";
import { SlackClientPresence } from "../ports/slack-client-presence";
import { ChatEvents } from "../repositories/chat-events";
import { ChatPreferencesStore } from "../repositories/chat-preferences";
import type { Viewer } from "../repositories/db/viewer";
import { claimNotice } from "../repositories/notices/notice-claims";
import { NoticeReads } from "../repositories/notices/notice-reads";
import { type ChatHintSignal, ChatHints } from "./chat-hints";
import {
  messageNotices,
  type NoticeFrame,
  type NoticeStepDeps,
  reminderNotices,
} from "./notice-steps";
import { ReminderChanges } from "./reminder-changes";

type Trigger =
  | { readonly _tag: "Workspace"; readonly workspaceId: string }
  | { readonly _tag: "All" }
  | { readonly _tag: "Reminders" };

const ALL: Trigger = { _tag: "All" };
const REMINDERS: Trigger = { _tag: "Reminders" };

const triggerOf = (signal: ChatHintSignal): Option.Option<Trigger> => {
  switch (signal._tag) {
    case "Changed":
      return Option.some({
        _tag: "Workspace",
        workspaceId: signal.workspaceId,
      });
    case "Resync":
      return Option.some(ALL);
    default:
      return Option.none();
  }
};

const startCursor = (
  resume: Option.Option<NoticeCursor>,
  viewers: readonly Viewer[],
  now: number
): NoticeCursor =>
  Option.getOrElse(resume, () => ({
    ...freshCursor(now),
    seqs: Object.fromEntries(
      viewers.map((viewer) => [viewer.workspace.id, viewer.workspace.eventSeq])
    ),
  }));

export interface NoticesShape {
  readonly stream: (
    session: Session,
    resume: Option.Option<NoticeCursor>
  ) => Effect.Effect<Stream.Stream<NoticeFrame>, never, Scope.Scope>;
}

export class Notices extends Context.Tag("@avazal/chat/Notices")<
  Notices,
  NoticesShape
>() {}

export const NoticesLive = Layer.effect(
  Notices,
  Effect.gen(function* () {
    const db = yield* Database;
    const reads = yield* NoticeReads;
    const hints = yield* ChatHints;
    const events = yield* ChatEvents;
    const preferences = yield* ChatPreferencesStore;
    const reminderChanges = yield* ReminderChanges;
    const sent = yield* Effect.serviceOption(SentNotices);
    const presence = yield* Effect.serviceOption(SlackClientPresence);

    const stream = (session: Session, resume: Option.Option<NoticeCursor>) =>
      Effect.gen(function* () {
        const signals = yield* hints.subscribe(session.organizationId);
        const now = yield* Clock.currentTimeMillis;
        const opened = yield* reads.viewers(session);
        const viewers = yield* Ref.make(opened);
        const initial = startCursor(resume, opened, now);
        const feedId =
          initial.feedId ?? (yield* Effect.sync(() => crypto.randomUUID()));
        const deps: NoticeStepDeps = {
          claim: (notice) => claimNotice(db, session, notice.id, feedId),
          cursor: yield* Ref.make<NoticeCursor>({ ...initial, feedId }),
          delivered: makeNoticeLog(),
          events,
          log: makeNoticeLog(),
          mentioned: makeNoticeLog(),
          preferences,
          presence,
          reads,
          session,
          sent,
        };
        const joined = Effect.gen(function* () {
          const latest = yield* reads.viewers(session);
          yield* Ref.set(viewers, latest);
          yield* Ref.update(deps.cursor, (cursor) => ({
            ...cursor,
            seqs: {
              ...Object.fromEntries(
                latest.map((viewer) => [viewer.workspace.id, 0])
              ),
              ...cursor.seqs,
            },
          }));
          return latest;
        });
        const noticesIn = (
          current: readonly Viewer[],
          matches: (viewer: Viewer) => boolean
        ) =>
          Effect.map(
            Effect.forEach(current.filter(matches), (viewer) =>
              messageNotices(deps, viewer)
            ),
            (found) => found.flat()
          );
        const step = (trigger: Trigger) => {
          switch (trigger._tag) {
            case "Reminders":
              return Effect.flatMap(Ref.get(viewers), (known) =>
                reminderNotices(deps, known)
              );
            case "All":
              return Effect.flatMap(joined, (current) =>
                noticesIn(current, () => true)
              );
            default: {
              const inTrigger = (viewer: Viewer) =>
                viewer.workspace.id === trigger.workspaceId;
              return Effect.flatMap(Ref.get(viewers), (known) =>
                Effect.flatMap(
                  known.some(inTrigger) ? Effect.succeed(known) : joined,
                  (current) => noticesIn(current, inTrigger)
                )
              );
            }
          }
        };
        const changed = yield* PubSub.subscribe(reminderChanges);
        const nextReminder = Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const next = yield* reads.nextReminder(
            yield* Ref.get(viewers),
            new Date(now)
          );
          yield* Option.match(next, {
            onNone: () => Queue.take(changed),
            onSome: (at) =>
              Effect.race(
                Queue.take(changed),
                Effect.sleep(Duration.millis(at.getTime() - now))
              ),
          });
          return REMINDERS;
        });
        const triggers = Stream.merge(
          signals.pipe(Stream.filterMap(triggerOf)),
          Stream.repeatEffect(nextReminder)
        );
        const marked = (found: Effect.Effect<readonly NoticeFrame[]>) =>
          Effect.zipWith(found, Ref.get(deps.cursor), (frames, cursor) => [
            ...frames,
            { cursor: encodeNoticeCursor(cursor) },
          ]);
        return Stream.concat(
          Stream.fromEffect(
            marked(Option.isSome(resume) ? step(ALL) : Effect.succeed([]))
          ),
          triggers.pipe(Stream.mapEffect((trigger) => marked(step(trigger))))
        ).pipe(
          Stream.flattenIterables,
          Stream.changesWith(
            (previous, next) =>
              !("notice" in next) && previous.cursor === next.cursor
          )
        );
      }).pipe(Effect.withSpan("Notices.stream"));

    return Notices.of({ stream });
  })
);
