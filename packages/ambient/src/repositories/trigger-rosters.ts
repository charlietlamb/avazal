import type { Place, RosterMember, Rosters } from "@avazal/chat/domain/rosters";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatConversationMember,
  chatMember,
  chatWorkspace,
} from "@avazal/db/schema";
import { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import { and, eq, inArray } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect";

export interface TriggerRostersShape {
  readonly load: (
    organizationId: string,
    conversationIds: readonly string[]
  ) => Effect.Effect<Rosters>;
  readonly memberIds: (
    organizationId: string,
    userId: string
  ) => Effect.Effect<readonly string[]>;
}

export class TriggerRosters extends Context.Tag(
  "@avazal/ambient/TriggerRosters"
)<TriggerRosters, TriggerRostersShape>() {}

const HOME = "home";

const NO_ROSTERS: Rosters = { homeOrg: HOME, places: new Map() };

const decodeKind = Schema.decodeUnknownOption(ConversationKind);
const decodeShared = Schema.decodeUnknownOption(SharedState);

interface MemberRow {
  readonly conversationId: string;
  readonly homeOrg: string;
  readonly id: string;
  readonly isGuest: boolean | null;
  readonly orgExternalId: string | null;
}

const rosterMember = (row: MemberRow): RosterMember => ({
  id: row.id,
  isGuest: row.isGuest ?? true,
  orgExternalId: row.orgExternalId === row.homeOrg ? null : row.orgExternalId,
});

export const TriggerRostersLive = Layer.effect(
  TriggerRosters,
  Effect.gen(function* () {
    const db = yield* Database;

    const conversations = (organizationId: string, ids: readonly string[]) =>
      Effect.promise(() =>
        db
          .select({
            conversationId: chatConversation.id,
            kind: chatConversation.kind,
            shared: chatConversation.shared,
          })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.organizationId, organizationId),
              inArray(chatConversation.id, [...ids])
            )
          )
      );

    const members = (organizationId: string, ids: readonly string[]) =>
      Effect.promise(() =>
        db
          .select({
            conversationId: chatConversationMember.conversationId,
            homeOrg: chatWorkspace.externalId,
            id: chatConversationMember.memberExternalId,
            isGuest: chatMember.isGuest,
            orgExternalId: chatMember.orgExternalId,
          })
          .from(chatConversationMember)
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatConversationMember.workspaceId)
          )
          .leftJoin(
            chatMember,
            and(
              eq(chatMember.workspaceId, chatConversationMember.workspaceId),
              eq(chatMember.externalId, chatConversationMember.memberExternalId)
            )
          )
          .where(
            and(
              eq(chatConversationMember.organizationId, organizationId),
              inArray(chatConversationMember.conversationId, [...ids])
            )
          )
      );

    const load = Effect.fn("TriggerRosters.load")(function* (
      organizationId: string,
      conversationIds: readonly string[]
    ) {
      const ids = Arr.dedupe(conversationIds);
      if (ids.length === 0) {
        return NO_ROSTERS;
      }
      const { places, roster } = yield* Effect.all(
        {
          places: conversations(organizationId, ids),
          roster: members(organizationId, ids),
        },
        { concurrency: "unbounded" }
      );
      const byConversation = Arr.groupBy(roster, (row) => row.conversationId);
      const known = places.flatMap((row): Place[] =>
        Option.match(
          Option.all({
            kind: decodeKind(row.kind),
            shared: decodeShared(row.shared),
          }),
          {
            onNone: () => [],
            onSome: ({ kind, shared }) => [
              {
                conversationId: row.conversationId,
                kind,
                members: (byConversation[row.conversationId] ?? []).map(
                  rosterMember
                ),
                shared,
              },
            ],
          }
        )
      );
      return {
        homeOrg: HOME,
        places: new Map(known.map((place) => [place.conversationId, place])),
      };
    });

    const memberIds = (organizationId: string, userId: string) =>
      Effect.promise(() =>
        db
          .select({ id: chatAccount.memberExternalId })
          .from(chatAccount)
          .where(
            and(
              eq(chatAccount.organizationId, organizationId),
              eq(chatAccount.userId, userId)
            )
          )
      ).pipe(
        Effect.map((rows) => rows.map(({ id }) => id)),
        Effect.withSpan("TriggerRosters.memberIds")
      );

    return TriggerRosters.of({ load, memberIds });
  })
);
