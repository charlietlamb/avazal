import { Database } from "@avazal/db/client";
import { member, organization, user } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import {
  canManageOrganization,
  DomainIneligible,
  DomainTaken,
  parseOrganizationRole,
  type OrganizationSettings as Settings,
} from "@avazal/schema/organization";
import { and, eq, ne } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { joinableDomain } from "./email-domain";

export class NotPermitted extends Schema.TaggedError<NotPermitted>()(
  "NotPermitted",
  {}
) {}

export interface OrganizationSettingsShape {
  readonly get: (session: Session) => Effect.Effect<Settings>;
  readonly setAutoJoin: (
    session: Session,
    enabled: boolean
  ) => Effect.Effect<Settings, NotPermitted | DomainIneligible | DomainTaken>;
}

export class OrganizationSettings extends Context.Tag(
  "@avazal/auth/OrganizationSettings"
)<OrganizationSettings, OrganizationSettingsShape>() {}

export const OrganizationSettingsLive = Layer.effect(
  OrganizationSettings,
  Effect.gen(function* () {
    const db = yield* Database;

    const load = (session: Session) =>
      Effect.promise(() =>
        db
          .select({
            role: member.role,
            autoJoinDomain: organization.autoJoinDomain,
            email: user.email,
          })
          .from(member)
          .innerJoin(organization, eq(organization.id, member.organizationId))
          .innerJoin(user, eq(user.id, member.userId))
          .where(
            and(
              eq(member.userId, session.userId),
              eq(member.organizationId, session.organizationId)
            )
          )
      ).pipe(
        Effect.flatMap(([row]) =>
          row
            ? Effect.succeed({
                role: parseOrganizationRole(row.role),
                autoJoinDomain: row.autoJoinDomain,
                eligibleDomain: joinableDomain(row.email),
              } satisfies Settings)
            : Effect.dieMessage("session member missing")
        )
      );

    const claimedElsewhere = (session: Session, domain: string) =>
      Effect.promise(() =>
        db
          .select({ id: organization.id })
          .from(organization)
          .where(
            and(
              eq(organization.autoJoinDomain, domain),
              ne(organization.id, session.organizationId)
            )
          )
          .limit(1)
      ).pipe(Effect.map((rows) => rows.length > 0));

    const writeDomain = (session: Session, domain: string | null) =>
      Effect.promise(() =>
        db
          .update(organization)
          .set({ autoJoinDomain: domain })
          .where(eq(organization.id, session.organizationId))
      );

    const setAutoJoin = (session: Session, enabled: boolean) =>
      Effect.gen(function* () {
        const current = yield* load(session);
        if (!canManageOrganization(current.role)) {
          return yield* new NotPermitted();
        }
        if (!enabled) {
          yield* writeDomain(session, null);
          return { ...current, autoJoinDomain: null };
        }
        const domain = current.eligibleDomain;
        if (domain === null) {
          return yield* new DomainIneligible();
        }
        if (yield* claimedElsewhere(session, domain)) {
          return yield* new DomainTaken();
        }
        yield* writeDomain(session, domain);
        return { ...current, autoJoinDomain: domain };
      }).pipe(
        Effect.withSpan("OrganizationSettings.setAutoJoin"),
        Effect.annotateLogs({ organizationId: session.organizationId, enabled })
      );

    return OrganizationSettings.of({
      get: (session) =>
        load(session).pipe(
          Effect.withSpan("OrganizationSettings.get"),
          Effect.annotateLogs({ organizationId: session.organizationId })
        ),
      setAutoJoin,
    });
  })
);
