import { member } from "@avazal/accounts/tables/members";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import { Directory } from "@avazal/ledger/api/directory";
import { oauthClient, oauthConsent } from "@avazal/ledger/db/tables/oauth";
import { personOf } from "@avazal/ledger/schema/person-of";
import {
  ConnectedApps,
  Members,
  OrgSettings,
  Role,
} from "@avazal/ledger/schema/settings";
import { storeCall } from "@avazal/ledger/store/store-call";
import { and, asc, desc, eq, lte } from "drizzle-orm";
import { DateTime, Effect, Layer, Option, Schema } from "effect";
import { AuthDatabase } from "./auth/auth-database";

const MAX_MEMBERS = 500;
const MAX_APPS = 100;

const decoded =
  <A, I>(schema: Schema.Schema<A, I>) =>
  <E, R>(self: Effect.Effect<unknown, E, R>) =>
    Effect.flatMap(self, (value) =>
      Effect.orDie(Schema.decodeUnknown(schema)(value))
    );

const roleOf = Schema.decodeUnknownOption(Role);

export const DirectoryLive = Layer.effect(
  Directory,
  Effect.map(AuthDatabase, (db) => {
    const roleRow = (
      orgId: string,
      userId: string,
      memberSince?: DateTime.Utc
    ) =>
      storeCall(() =>
        db
          .select({ role: member.role })
          .from(member)
          .where(
            and(
              eq(member.organizationId, orgId),
              eq(member.userId, userId),
              memberSince === undefined
                ? undefined
                : lte(member.createdAt, DateTime.toDate(memberSince))
            )
          )
          .limit(1)
      ).pipe(
        Effect.map(([row]) =>
          Option.flatMap(Option.fromNullable(row), ({ role }) => roleOf(role))
        )
      );

    return Directory.of({
      role: roleRow,
      members: (orgId) =>
        storeCall(() =>
          db
            .select({
              userId: member.userId,
              role: member.role,
              name: user.name,
              email: user.email,
              image: user.image,
            })
            .from(member)
            .innerJoin(user, eq(user.id, member.userId))
            .where(eq(member.organizationId, orgId))
            .orderBy(asc(user.name), asc(member.userId))
            .limit(MAX_MEMBERS)
        ).pipe(
          Effect.map((rows) => ({
            items: rows.map(({ userId, image, ...row }) => ({
              ...row,
              personId: personOf(userId),
              ...(image ? { image } : {}),
            })),
          })),
          decoded(Members)
        ),
      settings: (orgId, userId) =>
        storeCall(() =>
          db
            .select({
              id: organization.id,
              name: organization.name,
              logo: organization.logo,
              role: member.role,
            })
            .from(organization)
            .innerJoin(member, eq(member.organizationId, organization.id))
            .where(and(eq(organization.id, orgId), eq(member.userId, userId)))
            .limit(1)
        ).pipe(
          Effect.flatMap(([row]) => Effect.orDie(Effect.fromNullable(row))),
          Effect.map(({ logo, ...row }) => ({
            ...row,
            person: personOf(userId),
            ...(logo ? { logo } : {}),
          })),
          decoded(OrgSettings)
        ),
      apps: (orgId, userId) =>
        storeCall(() =>
          db
            .select({
              clientId: oauthConsent.clientId,
              name: oauthClient.name,
              scopes: oauthConsent.scopes,
              connectedAt: oauthConsent.createdAt,
            })
            .from(oauthConsent)
            .innerJoin(
              oauthClient,
              eq(oauthClient.clientId, oauthConsent.clientId)
            )
            .where(
              and(
                eq(oauthConsent.referenceId, orgId),
                eq(oauthConsent.userId, userId)
              )
            )
            .orderBy(desc(oauthConsent.createdAt))
            .limit(MAX_APPS)
        ).pipe(
          Effect.map((rows) => ({
            items: rows.map(({ connectedAt, ...row }) => ({
              ...row,
              name: row.name ?? row.clientId,
              ...(connectedAt
                ? { connectedAt: connectedAt.toISOString() }
                : {}),
            })),
          })),
          decoded(ConnectedApps)
        ),
    });
  })
);
