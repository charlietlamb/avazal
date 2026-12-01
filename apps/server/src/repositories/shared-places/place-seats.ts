import { slackSignins } from "@avazal/auth/membership/member-queries";
import { chatAccount, chatMember } from "@avazal/db/schema";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import { and, eq, inArray, or } from "drizzle-orm";
import { Effect } from "effect";
import { type PlaceStore, traced, uniqueOf, unlessEmpty } from "./place-store";
import type { RosterSeat, SlackSeat } from "./place-types";

export const makePlaceSeats = ({ db }: PlaceStore) => {
  const fullMembersOf = (seats: readonly RosterSeat[]) =>
    unlessEmpty(seats, () =>
      traced("fullMembers")(() =>
        db
          .select({
            workspaceId: chatMember.workspaceId,
            externalId: chatMember.externalId,
          })
          .from(chatMember)
          .where(
            and(
              inArray(chatMember.workspaceId, [
                ...uniqueOf(seats.map((seat) => seat.workspaceId)),
              ]),
              inArray(chatMember.externalId, [
                ...uniqueOf(seats.map((seat) => seat.memberExternalId)),
              ]),
              eq(chatMember.isGuest, false),
              eq(chatMember.isDeleted, false)
            )
          )
      )
    );

  const seats = (userId: string) =>
    Effect.gen(function* () {
      const [accounts, signins] = yield* Effect.all(
        [
          traced("accounts")(() =>
            db
              .select({
                workspaceId: chatAccount.workspaceId,
                memberExternalId: chatAccount.memberExternalId,
              })
              .from(chatAccount)
              .where(
                and(
                  eq(chatAccount.userId, userId),
                  eq(chatAccount.status, "active")
                )
              )
          ),
          Effect.promise(() => slackSignins(db, userId)),
        ],
        { concurrency: "unbounded" }
      );
      const signedIn = yield* unlessEmpty(signins, () =>
        traced("signins")(() =>
          db
            .select({
              workspaceId: chatMember.workspaceId,
              externalId: chatMember.externalId,
            })
            .from(chatMember)
            .where(
              and(
                eq(chatMember.isDeleted, false),
                or(
                  ...signins.map((signin) =>
                    and(
                      eq(chatMember.externalId, signin.userId),
                      eq(chatMember.orgExternalId, signin.teamId)
                    )
                  )
                )
              )
            )
        )
      );
      const found = [
        ...accounts.map(
          (row): RosterSeat => ({
            connected: true,
            memberExternalId: row.memberExternalId,
            workspaceId: toWorkspaceId(row.workspaceId),
          })
        ),
        ...signedIn.map(
          (row): RosterSeat => ({
            connected: false,
            memberExternalId: row.externalId,
            workspaceId: toWorkspaceId(row.workspaceId),
          })
        ),
      ];
      const full = yield* fullMembersOf(found);
      return found.map(
        (seat): SlackSeat => ({
          ...seat,
          guest: !full.some(
            (row) =>
              row.workspaceId === seat.workspaceId &&
              row.externalId === seat.memberExternalId
          ),
        })
      );
    }).pipe(Effect.withSpan("SharedPlaces.seats"));

  return { seats };
};
