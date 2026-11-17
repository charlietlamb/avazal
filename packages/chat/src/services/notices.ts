import type { Session } from "@avazal/schema/principal";
import {
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Ref,
  type Scope,
  Stream,
} from "effect";
import {
  freshCursor,
  type NoticeCursor,
} from "../domain/notices/notice-cursor";
import { makeNoticeLog } from "../domain/notices/notice-log";
import { ChatEvents } from "../repositories/chat-events";
import { ChatPreferencesStore } from "../repositories/chat-preferences";
import type { Viewer } from "../repositories/db/viewer";
import { NoticeReads } from "../repositories/notices/notice-reads";
import { type ChatHintSignal, ChatHints } from "./chat-hints";
import {
  messageNotices,
  type NoticeEnvelope,
  type NoticeStepDeps,
  reminderNotices,
} from "./notice-steps";

type Trigger =
  | { readonly _tag: "Workspace"; readonly workspaceId: string }
  | { readonly _tag: "All" }
  | { readonly _tag: "Reminders" };

const REMINDER_EVERY = "15 seconds";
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
  ) => Effect.Effect<Stream.Stream<NoticeEnvelope>, never, Scope.Scope>;
}

export class Notices extends Context.Tag("@avazal/chat/Notices")<
  Notices,
  NoticesShape
>() {}

export const NoticesLive = Layer.effect(
  Notices,
  Effect.gen(function* () {
    const reads = yield* NoticeReads;
    const hints = yield* ChatHints;
    const events = yield* ChatEvents;
    const preferences = yield* ChatPreferencesStore;

    const stream = (session: Session, resume: Option.Option<NoticeCursor>) =>
      Effect.gen(function* () {
        const signals = yield* hints.subscribe(session.organizationId);
        const now = yield* Clock.currentTimeMillis;
        const opened = yield* reads.viewers(session);
        const viewers = yield* Ref.make(opened);
        const deps: NoticeStepDeps = {
          cursor: yield* Ref.make(startCursor(resume, opened, now)),
          events,
          log: makeNoticeLog(),
          preferences,
          reads,
          session,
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
        const triggers = Stream.merge(
          signals.pipe(Stream.filterMap(triggerOf)),
          Stream.tick(REMINDER_EVERY).pipe(Stream.as(REMINDERS))
        );
        return Stream.concat(
          Option.isSome(resume) ? Stream.make(ALL) : Stream.empty,
          triggers
        ).pipe(Stream.mapEffect(step), Stream.flattenIterables);
      }).pipe(Effect.withSpan("Notices.stream"));

    return Notices.of({ stream });
  })
);
