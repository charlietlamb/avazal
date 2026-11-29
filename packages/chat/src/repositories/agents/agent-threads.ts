import { Database } from "@avazal/db/client";
import { agentIdentity, agentThread, agentWake } from "@avazal/db/schema";
import type { AgentIdentityId } from "@avazal/schema/agents/identity";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { and, desc, eq, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option } from "effect";

export const WHOLE_CONVERSATION = "";

export interface ThreadRef {
  readonly conversationId: ConversationId;
  readonly organizationId: string;
  readonly rootId: string;
}

export class AgentThreads extends Context.Tag("@avazal/chat/AgentThreads")<
  AgentThreads,
  {
    readonly claim: (
      identityId: AgentIdentityId,
      thread: ThreadRef
    ) => Effect.Effect<void>;
    readonly firstWake: (
      organizationId: string,
      conversationId: ConversationId,
      messageId: string
    ) => Effect.Effect<boolean>;
    readonly ownerOf: (
      thread: ThreadRef
    ) => Effect.Effect<Option.Option<AgentIdentityId>>;
  }
>() {}

export const AgentThreadsLive = Layer.effect(
  AgentThreads,
  Effect.gen(function* () {
    const db = yield* Database;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const claim = Effect.fn("AgentThreads.claim")(function* (
      identityId: AgentIdentityId,
      thread: ThreadRef
    ) {
      const at = yield* now;
      yield* Effect.promise(() =>
        db
          .insert(agentThread)
          .select(
            db
              .select({
                identityId: agentIdentity.id,
                organizationId: agentIdentity.organizationId,
                conversationId: sql`${thread.conversationId}`.as(
                  "conversation_id"
                ),
                rootMessageId: sql`${thread.rootId}`.as("root_message_id"),
                createdAt: sql`${at}`.as("created_at"),
                spokeAt: sql`${at}`.as("spoke_at"),
              })
              .from(agentIdentity)
              .where(
                and(
                  eq(agentIdentity.id, identityId),
                  eq(agentIdentity.organizationId, thread.organizationId)
                )
              )
          )
          .onConflictDoUpdate({
            target: [
              agentThread.identityId,
              agentThread.conversationId,
              agentThread.rootMessageId,
            ],
            set: { spokeAt: at },
          })
      );
    });

    const ownerOf = Effect.fn("AgentThreads.ownerOf")(function* (
      thread: ThreadRef
    ) {
      const [row] = yield* Effect.promise(() =>
        db
          .select({ identityId: agentThread.identityId })
          .from(agentThread)
          .where(
            and(
              eq(agentThread.organizationId, thread.organizationId),
              eq(agentThread.conversationId, thread.conversationId),
              eq(agentThread.rootMessageId, thread.rootId)
            )
          )
          .orderBy(desc(agentThread.spokeAt))
          .limit(1)
      );
      return Option.fromNullable(
        row?.identityId as AgentIdentityId | undefined
      );
    });

    const firstWake = Effect.fn("AgentThreads.firstWake")(function* (
      organizationId: string,
      conversationId: ConversationId,
      messageId: string
    ) {
      const createdAt = yield* now;
      const inserted = yield* Effect.promise(() =>
        db
          .insert(agentWake)
          .values({ organizationId, conversationId, messageId, createdAt })
          .onConflictDoNothing()
          .returning({ messageId: agentWake.messageId })
      );
      return inserted.length > 0;
    });

    return AgentThreads.of({ claim, ownerOf, firstWake });
  })
);
