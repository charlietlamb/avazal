import type { Place, RosterMember, Rosters } from "@avazal/chat/domain/rosters";
import { ownedBy } from "@avazal/chat/repositories/db/viewer";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatConversationMember,
  chatMember,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import type { Session } from "@avazal/schema/principal";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect";

export interface TriggerRostersShape {
  readonly joined: (
    owner: Session,
    conversationIds: readonly string[]
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly load: (
    organizationId: string,
    conversationIds: readonly string[]
  ) => Effect.Effect<Rosters>;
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

    const joined = (owner: Session, conversationIds: readonly string[]) =>
      conversationIds.length === 0
        ? Effect.succeed<ReadonlySet<string>>(new Set())
        : Effect.promise(() =>
            db
              .select({ id: chatMembership.conversationId })
              .from(chatMembership)
              .innerJoin(
                chatAccount,
                eq(chatAccount.id, chatMembership.accountId)
              )
              .where(
                and(
                  inArray(chatMembership.conversationId, [...conversationIds]),
                  isNull(chatMembership.leftAt),
                  ownedBy(owner)
                )
              )
          ).pipe(
            Effect.map(
              (rows): ReadonlySet<string> => new Set(rows.map(({ id }) => id))
            ),
            Effect.withSpan("TriggerRosters.joined")
          );

    return TriggerRosters.of({ load, joined });
  })
);
