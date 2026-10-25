import { ChatReads } from "@avazal/chat/chat-reads";
import type { SidebarPage } from "@avazal/schema/chat-api";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Effect, Layer, Ref } from "effect";
import { ChatJobs } from "./chat-jobs";

const REFRESH_EVERY_MS = 20_000;
const MOST_CONVERSATIONS = 20;

export interface ReadRefreshShape {
  readonly lookUnread: (
    session: Session,
    page: SidebarPage
  ) => Effect.Effect<void>;
}

export class ReadRefresh extends Context.Tag("@avazal/chat-sync/ReadRefresh")<
  ReadRefresh,
  ReadRefreshShape
>() {}

export const looksUnread = (page: SidebarPage) =>
  page.rows
    .filter((row) => row.unread > 0 || row.mentions > 0)
    .map((row) => row.conversation.id)
    .slice(0, MOST_CONVERSATIONS);

export const ReadRefreshLive = Layer.effect(
  ReadRefresh,
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    const jobs = yield* ChatJobs;
    const lastAsked = yield* Ref.make(new Map<string, number>());

    const due = (key: string) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.modify(lastAsked, (asked) => {
          const last = asked.get(key);
          if (last !== undefined && now - last < REFRESH_EVERY_MS) {
            return [false, asked] as const;
          }
          return [true, new Map(asked).set(key, now)] as const;
        })
      );

    const lookUnread = (session: Session, page: SidebarPage) =>
      Effect.gen(function* () {
        const conversationIds = looksUnread(page);
        if (
          page.workspace.capabilities.readState !== "write+poll" ||
          conversationIds.length === 0 ||
          !(yield* due(`${session.userId}:${page.workspace.id}`))
        ) {
          return;
        }
        const connection = (yield* reads.workspaces(session)).find(
          (candidate) =>
            candidate.workspace.id === page.workspace.id &&
            candidate.account.status === "active"
        );
        if (connection === undefined) {
          return;
        }
        yield* jobs.enqueue({
          _tag: "ChatRefreshReads",
          accountId: connection.account.id,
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

    return ReadRefresh.of({ lookUnread });
  })
);
