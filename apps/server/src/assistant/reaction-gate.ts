import type { RunReaction } from "@avazal/ambient/domain/jobs";
import type { Reacted } from "@avazal/chat/ports/ingest-announcements";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { Database } from "@avazal/db/client";
import { chatAccount } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { EmojiName } from "@avazal/schema/slack/ids";
import { and, eq } from "drizzle-orm";
import {
  Array as Arr,
  Cache,
  Clock,
  Context,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";

const ROSTER_TTL = Duration.minutes(1);

interface Reactor {
  readonly emojis: ReadonlySet<string>;
  readonly organizationId: OrganizationId;
  readonly userId: UserId;
}

type Roster = ReadonlyMap<string, Reactor>;

const decodeEmoji = Schema.decodeUnknownOption(EmojiName);

export class ReactionGate extends Context.Tag("@avazal/server/ReactionGate")<
  ReactionGate,
  {
    readonly jobsOf: (
      reactions: readonly Reacted[]
    ) => Effect.Effect<readonly RunReaction[]>;
  }
>() {}

export const ReactionGateLive = Layer.effect(
  ReactionGate,
  Effect.gen(function* () {
    const db = yield* Database;
    const preferences = yield* ChatPreferencesStore;

    const rosterOf = (workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const accounts = yield* Effect.promise(() =>
          db
            .select({
              organizationId: chatAccount.organizationId,
              userId: chatAccount.userId,
              memberExternalId: chatAccount.memberExternalId,
            })
            .from(chatAccount)
            .where(
              and(
                eq(chatAccount.workspaceId, workspaceId),
                eq(chatAccount.status, "active")
              )
            )
        );
        const reactors = yield* Effect.forEach(
          accounts,
          (account) =>
            Effect.map(
              preferences.get(account),
              ({ reactionTriggers }) =>
                [
                  account.memberExternalId,
                  {
                    emojis: new Set<string>(Object.values(reactionTriggers)),
                    organizationId: OrganizationId.make(account.organizationId),
                    userId: UserId.make(account.userId),
                  },
                ] as const
            ),
          { concurrency: 8 }
        );
        return new Map(reactors) satisfies Roster;
      }).pipe(Effect.withSpan("ReactionGate.roster"));

    const rosters = yield* Cache.make({
      capacity: 1024,
      timeToLive: ROSTER_TTL,
      lookup: rosterOf,
    });

    const jobOf =
      (at: DateTime.Utc) =>
      (reacted: Reacted): Effect.Effect<Option.Option<RunReaction>> =>
        Effect.map(rosters.get(reacted.workspaceId), (roster) =>
          Option.flatMap(
            Option.fromNullable(roster.get(reacted.memberExternalId)),
            (reactor) =>
              reactor.emojis.has(reacted.emoji)
                ? Option.map(decodeEmoji(reacted.emoji), (emoji) => ({
                    _tag: "RunReaction" as const,
                    userId: reactor.userId,
                    organizationId: reactor.organizationId,
                    ref: {
                      source: "chat" as const,
                      conversationId: reacted.conversationId,
                      id: reacted.messageId,
                    },
                    emoji,
                    added: reacted.added,
                    at,
                  }))
                : Option.none()
          )
        );

    const jobsOf = (reactions: readonly Reacted[]) =>
      Arr.isEmptyReadonlyArray(reactions)
        ? Effect.succeed([])
        : Effect.gen(function* () {
            const at = DateTime.unsafeMake(yield* Clock.currentTimeMillis);
            return Arr.getSomes(yield* Effect.forEach(reactions, jobOf(at)));
          }).pipe(Effect.withSpan("ReactionGate.jobsOf"));

    return ReactionGate.of({ jobsOf });
  })
);
