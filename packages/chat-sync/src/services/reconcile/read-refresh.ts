import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import type { SidebarPage } from "@avazal/schema/chat/api/read";
import type { Session } from "@avazal/schema/principal";
import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Ref,
} from "effect";
import { ChatJobs } from "../chat-jobs";

const REFRESH_EVERY_MS = 20_000;
const MOST_CONVERSATIONS = 20;

export interface ReadRefreshShape {
  readonly confirmMemberships: (
    session: Session,
    page: SidebarPage
  ) => Effect.Effect<void>;
  readonly lookUnread: (
    session: Session,
    page: SidebarPage
  ) => Effect.Effect<void>;
}

export class ReadRefresh extends Context.Tag("@avazal/chat-sync/ReadRefresh")<
  ReadRefresh,
  ReadRefreshShape
>() {}

const unreadIds = (page: SidebarPage) =>
  page.rows
    .filter((row) => row.unread > 0 || row.mentions > 0)
    .map((row) => row.conversation.id);

export const unreadWindow = <A>(unread: readonly A[], offset: number) => {
  if (unread.length <= MOST_CONVERSATIONS) {
    return unread;
  }
  const start = offset % unread.length;
  return [...unread.slice(start), ...unread.slice(0, start)].slice(
    0,
    MOST_CONVERSATIONS
  );
};

interface Asked {
  readonly at: number;
  readonly offset: number;
}

export const ReadRefreshLive = Layer.effect(
  ReadRefresh,
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    const jobs = yield* ChatJobs;
    const lastAsked = yield* Ref.make(new Map<string, Asked>());
    const membershipsEvery = yield* Config.duration(
      "CHAT_MEMBERSHIP_CHECK_EVERY"
    ).pipe(Config.withDefault(Duration.minutes(5)), Effect.orDie);

    const due = (key: string, everyMs = REFRESH_EVERY_MS) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.modify(
          lastAsked,
          (asked): readonly [Option.Option<number>, Map<string, Asked>] => {
            const last = asked.get(key);
            if (last !== undefined && now - last.at < everyMs) {
              return [Option.none(), asked];
            }
            const offset = last?.offset ?? 0;
            return [
              Option.some(offset),
              new Map(asked).set(key, {
                at: now,
                offset: offset + MOST_CONVERSATIONS,
              }),
            ];
          }
        )
      );

    const activeConnection = (session: Session, page: SidebarPage) =>
      Effect.map(reads.workspaces(session), (connections) =>
        Option.fromNullable(
          connections.find(
            (candidate) =>
              candidate.workspace.id === page.workspace.id &&
              candidate.account.status === "active"
          )
        )
      );

    const confirmMemberships = (session: Session, page: SidebarPage) =>
      Effect.gen(function* () {
        const asked = yield* due(
          `memberships:${session.userId}:${page.workspace.id}`,
          Duration.toMillis(membershipsEvery)
        );
        if (Option.isNone(asked)) {
          return;
        }
        const connection = yield* activeConnection(session, page);
        if (Option.isNone(connection)) {
          return;
        }
        yield* jobs.enqueue({
          _tag: "ChatSyncMemberships",
          workspaceId: page.workspace.id,
          accountId: connection.value.account.id,
        });
      }).pipe(
        Effect.catchTag("Transient", (error) =>
          Effect.logWarning("membership check not enqueued").pipe(
            Effect.annotateLogs({ reason: error.reason })
          )
        ),
        Effect.withSpan("ReadRefresh.confirmMemberships")
      );

    const lookUnread = (session: Session, page: SidebarPage) =>
      Effect.gen(function* () {
        if (
          page.workspace.capabilities.readState !== "write+poll" ||
          unreadIds(page).length === 0
        ) {
          return;
        }
        const offset = yield* due(`${session.userId}:${page.workspace.id}`);
        if (Option.isNone(offset)) {
          return;
        }
        const conversationIds = unreadWindow(unreadIds(page), offset.value);
        const connection = yield* activeConnection(session, page);
        if (Option.isNone(connection)) {
          return;
        }
        yield* jobs.enqueue({
          _tag: "ChatRefreshReads",
          accountId: connection.value.account.id,
          conversationIds,
        });
      }).pipe(
        Effect.catchTag("Transient", (error) =>
          Effect.logWarning("read refresh not enqueued").pipe(
            Effect.annotateLogs({ reason: error.reason })
          )
        ),
        Effect.withSpan("ReadRefresh.lookUnread")
      );

    return ReadRefresh.of({ confirmMemberships, lookUnread });
  })
);
