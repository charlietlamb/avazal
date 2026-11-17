import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { Database } from "@avazal/db/client";
import { agentIdentity, member as memberTable } from "@avazal/db/schema";
import {
  type AgentIdentityId,
  IdentityReach,
  reaches,
} from "@avazal/schema/agents/identity";
import { IdentityNotFound } from "@avazal/schema/agents/identity-api";
import type { AgentRejected } from "@avazal/schema/agents/runs/errors";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { DirectoryAgent } from "@avazal/schema/public/agents";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { requireChannel } from "./reach";

type Entry = typeof DirectoryAgent.Type;

export class AgentDirectory extends Context.Tag(
  "@avazal/server/AgentDirectory"
)<
  AgentDirectory,
  {
    readonly list: (
      member: Member,
      conversationId: ConversationId
    ) => Effect.Effect<readonly Entry[], AgentRejected>;
    readonly get: (
      member: Member,
      conversationId: ConversationId,
      id: AgentIdentityId
    ) => Effect.Effect<Entry, AgentRejected | IdentityNotFound>;
  }
>() {}

const decodeReach = Schema.decodeUnknownOption(IdentityReach);
const decodeEntry = Schema.decodeUnknownSync(DirectoryAgent);

export const AgentDirectoryLive = Layer.effect(
  AgentDirectory,
  Effect.gen(function* () {
    const db = yield* Database;
    const lookups = yield* ChatLookups;

    const list = Effect.fn("AgentDirectory.list")(function* (
      member: Member,
      conversationId: ConversationId
    ) {
      yield* requireChannel(member, conversationId).pipe(
        Effect.provideService(ChatLookups, lookups)
      );
      const candidates = yield* Effect.promise(() =>
        db
          .select({
            id: agentIdentity.id,
            ownerUserId: agentIdentity.ownerUserId,
            name: agentIdentity.name,
            handle: agentIdentity.handle,
            picture: agentIdentity.picture,
            reach: agentIdentity.reach,
            permissions: agentIdentity.permissions,
          })
          .from(agentIdentity)
          .innerJoin(
            memberTable,
            and(
              eq(memberTable.organizationId, agentIdentity.organizationId),
              eq(memberTable.userId, agentIdentity.ownerUserId)
            )
          )
          .where(
            and(
              eq(agentIdentity.organizationId, member.organizationId),
              eq(agentIdentity.enabled, true),
              eq(agentIdentity.audience, "org")
            )
          )
      );
      const eligible = yield* Effect.filter(candidates, (candidate) =>
        Effect.gen(function* () {
          const reach = decodeReach(candidate.reach);
          if (
            Option.isNone(reach) ||
            !reaches(reach.value, conversationId) ||
            !candidate.permissions.includes("chat:read")
          ) {
            return false;
          }
          const viewer = yield* lookups.conversationViewer(
            {
              organizationId: member.organizationId,
              userId: candidate.ownerUserId,
            },
            conversationId
          );
          return Option.isSome(viewer) && !viewer.value.preview;
        })
      );
      return eligible.map((candidate) => decodeEntry(candidate));
    });

    return AgentDirectory.of({
      list,
      get: Effect.fn("AgentDirectory.get")(
        function* (member, conversationId, id) {
          const entries = yield* list(member, conversationId);
          return (
            entries.find((entry) => entry.id === id) ??
            (yield* new IdentityNotFound({
              message: "No addressable agent with that id is available here.",
            }))
          );
        }
      ),
    });
  })
);
