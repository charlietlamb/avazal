import { ChatReads, ChatReadsLive } from "@avazal/chat/repositories/chat-reads";
import { Database, DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto";
import { chatAccount, chatConversation, user } from "@avazal/db/schema";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { percentile } from "@avazal/testing/percentile";
import { BunRuntime } from "@effect/platform-bun";
import { and, desc, eq } from "drizzle-orm";
import { Console, Duration, Effect, Layer, Option, Schema } from "effect";
import { TEST_OWNER } from "../src/dev/seed/people";

const BUDGET_MS = 20;
const RUNS = 5;

const ReadsLive = ChatReadsLive.pipe(
  Layer.provideMerge(WorkspaceCryptoLive),
  Layer.provideMerge(DatabaseLive),
  Layer.provideMerge(DatabaseConfigLive)
);

const timed = <A>(label: string, run: Effect.Effect<A>) =>
  Effect.gen(function* () {
    yield* run;
    const samples: number[] = [];
    for (let index = 0; index < RUNS; index += 1) {
      const [elapsed] = yield* Effect.timed(run);
      samples.push(Duration.toMillis(elapsed));
    }
    const median = percentile(samples, 0.5);
    yield* Console.log(
      `${median <= BUDGET_MS ? "ok  " : "SLOW"} ${label.padEnd(28)} median ${median.toFixed(1)}ms`
    );
    return median;
  });

const program = Effect.gen(function* () {
  const db = yield* Database;
  const reads = yield* ChatReads;
  const [account] = yield* Effect.promise(() =>
    db
      .select({
        userId: chatAccount.userId,
        organizationId: chatAccount.organizationId,
        workspaceId: chatAccount.workspaceId,
      })
      .from(chatAccount)
      .innerJoin(user, eq(user.id, chatAccount.userId))
      .where(eq(user.email, TEST_OWNER.email))
      .limit(1)
  );
  if (account === undefined) {
    return yield* Effect.dieMessage("run bun run db:seed:chat bulk first");
  }
  const session: Session = account;
  const workspaceId = Schema.decodeUnknownSync(ChatWorkspaceId)(
    account.workspaceId
  );
  const [busiest] = yield* Effect.promise(() =>
    db
      .select({ id: chatConversation.id })
      .from(chatConversation)
      .where(
        and(
          eq(chatConversation.workspaceId, workspaceId),
          eq(chatConversation.kind, "channel")
        )
      )
      .orderBy(desc(chatConversation.latestMessageAt))
      .limit(1)
  );
  const conversationId = Schema.decodeUnknownSync(ConversationId)(busiest?.id);
  const page = yield* reads.messages(session, conversationId, {});
  const root = page.pipe(
    Option.flatMap((value) =>
      Option.fromNullable(
        value.messages.find(
          (message) => (message.thread?.replyCount ?? 0) > 0
        ) ?? value.messages.at(0)
      )
    ),
    Option.getOrUndefined
  );
  yield* timed("sidebar", reads.sidebar(session, workspaceId));
  yield* timed("stream page", reads.messages(session, conversationId, {}));
  yield* timed(
    "replies",
    reads.replies(session, conversationId, root?.id ?? ExternalId.make("0"))
  );
  yield* timed("activity all", reads.activity(session, workspaceId, "all"));
  yield* timed(
    "activity mentions",
    reads.activity(session, workspaceId, "mentions")
  );
  yield* timed("threads", reads.threads(session, workspaceId));
});

BunRuntime.runMain(program.pipe(Effect.provide(ReadsLive)));
