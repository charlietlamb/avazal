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
        const viewers = yield* reads.viewers(session);
        const deps: NoticeStepDeps = {
          cursor: yield* Ref.make(startCursor(resume, viewers, now)),
          events,
          log: makeNoticeLog(),
          preferences,
          reads,
          session,
        };
        const inWorkspaces = (matches: (viewer: Viewer) => boolean) =>
          Effect.map(
            Effect.forEach(viewers.filter(matches), (viewer) =>
              messageNotices(deps, viewer)
            ),
            (found) => found.flat()
          );
        const step = (trigger: Trigger) => {
          switch (trigger._tag) {
            case "Reminders":
              return reminderNotices(deps, viewers);
            case "All":
              return inWorkspaces(() => true);
            default:
              return inWorkspaces(
                (viewer) => viewer.workspace.id === trigger.workspaceId
              );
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
