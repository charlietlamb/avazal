import { Database } from "@avazal/db/client";
import { isRetraction } from "@avazal/schema/chat/notices/notice";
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
  Schedule,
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
import {
  acknowledgeNotice,
  claimOfferedNotice,
  LEGACY_OFFER_GRACE_MS,
  recoverOfferedNotice,
  releaseOfferedNotice,
} from "../repositories/notices/notice-claims";
import {
  mentionedNotices,
  NoticeOffers,
  NoticeOffersLive,
  retractOfferedNotice,
} from "../repositories/notices/notice-offers";
import { NoticeReads } from "../repositories/notices/notice-reads";
import { type ChatHintSignal, ChatHints } from "./chat-hints";
import { catchUpNotices } from "./notice-catch-up";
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
  | { readonly _tag: "CatchUp" }
  | { readonly _tag: "Reminders" }
  | { readonly _tag: "Retry"; readonly id?: string };

const RETRY: Trigger = { _tag: "Retry" };
const ALL: Trigger = { _tag: "All" };
const CATCH_UP: Trigger = { _tag: "CatchUp" };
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
  readonly acknowledge: NoticesShape["claim"];
  readonly claim: (
    session: Session,
    noticeId: string,
    clientId: string
  ) => Effect.Effect<boolean>;
  readonly release: NoticesShape["claim"];
  readonly stream: (
    session: Session,
    resume: Option.Option<NoticeCursor>,
    mode?: "client" | "server"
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
    const offers = yield* NoticeOffers;
    const reads = yield* NoticeReads;
    const hints = yield* ChatHints;
    const events = yield* ChatEvents;
    const preferences = yield* ChatPreferencesStore;
    const reminderChanges = yield* ReminderChanges;
    const sent = yield* Effect.serviceOption(SentNotices);
    const presence = yield* Effect.serviceOption(SlackClientPresence);

    const stream: NoticesShape["stream"] = (session, resume, mode = "server") =>
      Effect.gen(function* () {
        const signals = yield* hints.subscribe(session.organizationId);
        const releases = yield* hints.noticeReleases(
          session.organizationId,
          session.userId
        );
        const now = yield* Clock.currentTimeMillis;
        const opened = yield* reads.viewers(session);
        const viewers = yield* Ref.make(opened);
        const initial = startCursor(resume, opened, now);
        const feedId =
          initial.feedId ?? (yield* Effect.sync(() => crypto.randomUUID()));
        const deps: NoticeStepDeps = {
          claim: (notice, prefs) =>
            preferences.withCurrentNotificationPreferences(
              session,
              prefs,
              (tx) =>
                offers.offer(
                  tx,
                  session,
                  notice,
                  mode === "server" ? feedId : undefined
                )
            ),
          retract: (id) => retractOfferedNotice(db, session, id),
          retracted: makeNoticeLog(),
          cursor: yield* Ref.make<NoticeCursor>({ ...initial, feedId }),
          delivered: makeNoticeLog(),
          events,
          log: makeNoticeLog(),
          mentioned: (ids) => mentionedNotices(db, session, ids),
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
            case "Retry":
              return Effect.gen(function* () {
                const cursor = encodeNoticeCursor(yield* Ref.get(deps.cursor));
                const pending = yield* offers.retryable(session, trigger.id);
                const notices =
                  mode === "client"
                    ? pending
                    : yield* Effect.filter(pending, ({ id }) =>
                        recoverOfferedNotice(db, offers, session, id, feedId)
                      );
                return notices.map((notice) => {
                  deps.delivered.fresh(notice.id);
                  return { notice, cursor };
                });
              });
            case "Reminders":
              return Effect.flatMap(Ref.get(viewers), (known) =>
                reminderNotices(deps, known)
              );
            case "CatchUp":
              return Effect.flatMap(Ref.get(viewers), (known) =>
                catchUpNotices(deps, known)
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
          Stream.merge(
            signals.pipe(Stream.filterMap(triggerOf)),
            Stream.merge(
              releases.pipe(
                Stream.map((id): Trigger => ({ _tag: "Retry", id }))
              ),
              Stream.fromSchedule(Schedule.spaced("5 seconds")).pipe(
                Stream.as(RETRY)
              )
            )
          ),
          Stream.merge(
            Stream.repeatEffect(nextReminder),
            Stream.fromSchedule(Schedule.spaced("15 seconds")).pipe(
              Stream.as(CATCH_UP)
            )
          )
        );
        const legacyGrace = Duration.millis(LEGACY_OFFER_GRACE_MS);
        const legacyFrames = (frames: readonly NoticeFrame[]) =>
          mode === "client" ||
          !frames.some(
            (frame) => "notice" in frame && !isRetraction(frame.notice)
          )
            ? Effect.succeed(frames)
            : Effect.filter(frames, (frame) =>
                "notice" in frame && !isRetraction(frame.notice)
                  ? recoverOfferedNotice(
                      db,
                      offers,
                      session,
                      frame.notice.id,
                      feedId,
                      frame.notice
                    )
                  : Effect.succeed(true)
              ).pipe(Effect.delay(legacyGrace));
        const marked = (found: Effect.Effect<readonly NoticeFrame[]>) =>
          Effect.zipWith(found, Ref.get(deps.cursor), (frames, cursor) => [
            ...frames,
            { cursor: encodeNoticeCursor(cursor) },
          ]);
        const initialFrames = Option.isSome(resume)
          ? step(ALL).pipe(Effect.flatMap(legacyFrames))
          : Effect.succeed([]);
        return Stream.concat(
          Stream.fromEffect(marked(initialFrames)),
          Stream.concat(
            Stream.fromEffect(step(RETRY)),
            triggers.pipe(
              Stream.mapEffect((trigger) => {
                const frames = step(trigger);
                if (trigger._tag !== "Retry") {
                  return marked(frames.pipe(Effect.flatMap(legacyFrames)));
                }
                return mode === "server" && trigger.id !== undefined
                  ? marked(frames.pipe(Effect.delay(legacyGrace)))
                  : marked(frames);
              })
            )
          )
        ).pipe(
          Stream.flattenIterables,
          Stream.map((frame) =>
            mode === "client" &&
            "notice" in frame &&
            !isRetraction(frame.notice)
              ? {
                  ...frame,
                  notice: { ...frame.notice, offered: true as const },
                }
              : frame
          ),
          Stream.changesWith(
            (previous, next) =>
              !("notice" in next) && previous.cursor === next.cursor
          )
        );
      }).pipe(Effect.withSpan("Notices.stream"));

    return Notices.of({
      acknowledge: (session, id, clientId) =>
        acknowledgeNotice(db, session, id, clientId),
      claim: (session, id, clientId) =>
        claimOfferedNotice(db, offers, session, id, clientId),
      release: (session, id, clientId) =>
        releaseOfferedNotice(db, session, id, clientId),
      stream,
    });
  })
).pipe(Layer.provide(NoticeOffersLive));
