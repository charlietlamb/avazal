import { ChatOrgs } from "@avazal/chat/repositories/sealing/sealed-tables";
import {
  chatAccount,
  chatConversation,
  chatMember,
  chatOrg,
  chatWorkspace,
} from "@avazal/db/schema";
import { toConversationId } from "@avazal/schema/chat/ids";
import { and, eq, inArray, ne, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Array as Arr, Effect, Option } from "effect";
import { type PlaceStore, traced, uniqueOf } from "./place-store";
import type {
  PartnerRoute,
  SharedHost,
  SharedPlace,
  SlackSeat,
} from "./place-types";

const hostConversation = alias(chatConversation, "host_conversation");
const seatMember = alias(chatMember, "seat_member");

export const makePlaceTeams = ({ db, sealed }: PlaceStore) => {
  const teamOf = (
    name: string,
    workspaceId: string,
    memberIds: readonly string[],
    orgFilter: SQL | undefined
  ) =>
    Arr.isEmptyReadonlyArray(memberIds)
      ? Effect.succeedNone
      : traced(name)(() =>
          db
            .select({
              workspaceId: chatOrg.workspaceId,
              externalId: chatOrg.externalId,
              name: chatOrg.name,
            })
            .from(chatMember)
            .innerJoin(
              chatOrg,
              and(
                eq(chatOrg.workspaceId, chatMember.workspaceId),
                eq(chatOrg.externalId, chatMember.orgExternalId),
                orgFilter
              )
            )
            .where(
              and(
                eq(chatMember.workspaceId, workspaceId),
                inArray(chatMember.externalId, [...memberIds])
              )
            )
            .orderBy(chatOrg.externalId)
            .limit(1)
        ).pipe(
          Effect.flatMap((rows) => sealed.open(ChatOrgs, rows)),
          Effect.map(([team]) => Option.fromNullable(team?.name))
        );

  const teamName = (place: SharedPlace, seat: SlackSeat) =>
    Effect.map(
      teamOf("team", seat.workspaceId, [seat.memberExternalId], undefined),
      Option.getOrElse(() => place.workspaceName)
    );

  const partnerTeamName = (place: SharedPlace, host: SharedHost) =>
    teamOf(
      "partnerTeam",
      place.workspaceId,
      [...host.roster],
      eq(chatOrg.isHome, false)
    );

  const partnerRoute = (
    userId: string,
    place: SharedPlace,
    host: SharedHost,
    seat: SlackSeat
  ) =>
    traced("partnerRoute")(() =>
      db
        .select({
          organizationId: chatWorkspace.organizationId,
          conversationId: chatConversation.id,
        })
        .from(chatAccount)
        .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
        .innerJoin(
          seatMember,
          and(
            eq(seatMember.workspaceId, place.workspaceId),
            eq(seatMember.externalId, chatAccount.memberExternalId),
            eq(seatMember.orgExternalId, chatWorkspace.externalId),
            eq(seatMember.isGuest, false),
            eq(seatMember.isDeleted, false)
          )
        )
        .innerJoin(hostConversation, eq(hostConversation.id, host.id))
        .innerJoin(
          chatConversation,
          and(
            eq(chatConversation.workspaceId, chatWorkspace.id),
            eq(chatConversation.externalId, hostConversation.externalId),
            eq(chatConversation.isArchived, false)
          )
        )
        .where(
          and(
            eq(chatAccount.userId, userId),
            eq(chatAccount.status, "active"),
            eq(chatAccount.memberExternalId, seat.memberExternalId),
            eq(chatWorkspace.provider, "slack"),
            eq(chatWorkspace.status, "live"),
            ne(chatWorkspace.id, place.workspaceId),
            ne(chatWorkspace.externalId, place.workspaceExternalId)
          )
        )
        .orderBy(chatWorkspace.id)
        .limit(1)
    ).pipe(
      Effect.map(([route]) =>
        Option.map(
          Option.fromNullable(route),
          (found): PartnerRoute => ({
            organizationId: found.organizationId,
            conversationId: toConversationId(found.conversationId),
          })
        )
      )
    );

  const hasOutsiders = (place: SharedPlace) => {
    const roster = uniqueOf(place.hosts.flatMap((host) => [...host.roster]));
    return Arr.isEmptyReadonlyArray(roster)
      ? Effect.succeed(false)
      : traced("outsiders")(() =>
          db
            .select({ externalId: chatMember.externalId })
            .from(chatMember)
            .leftJoin(
              chatOrg,
              and(
                eq(chatOrg.workspaceId, chatMember.workspaceId),
                eq(chatOrg.externalId, chatMember.orgExternalId)
              )
            )
            .where(
              and(
                eq(chatMember.workspaceId, place.workspaceId),
                inArray(chatMember.externalId, roster),
                eq(chatMember.isDeleted, false),
                or(eq(chatMember.isGuest, true), eq(chatOrg.isHome, false))
              )
            )
            .limit(1)
        ).pipe(Effect.map(Arr.isNonEmptyReadonlyArray));
  };

  return { hasOutsiders, partnerRoute, partnerTeamName, teamName };
};
