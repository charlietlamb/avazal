import { requireFreshSession } from "@avazal/auth/deletion/fresh-session";
import { OrganizationDeletion } from "@avazal/auth/organizations/organization-deletion";
import {
  Billing,
  type BillingUnavailable,
} from "@avazal/billing/ports/billing";
import { Database } from "@avazal/db/client";
import { organization, session } from "@avazal/db/schema";
import { permits } from "@avazal/schema/access/org-permissions";
import {
  OrganizationConfirmationMismatch,
  type ReauthenticationRequired,
} from "@avazal/schema/organization";
import type { Member } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

type RemovalError = BillingUnavailable | HttpApiError.NotFound;
type RequestError =
  | RemovalError
  | HttpApiError.Forbidden
  | ReauthenticationRequired
  | OrganizationConfirmationMismatch;

export class OrganizationRemoval extends Context.Tag(
  "@avazal/server/OrganizationRemoval"
)<
  OrganizationRemoval,
  {
    readonly remove: (
      organizationId: string
    ) => Effect.Effect<void, RemovalError>;
    readonly request: (
      member: Member,
      confirmation: string
    ) => Effect.Effect<void, RequestError>;
  }
>() {}

export const OrganizationRemovalLive = Layer.effect(
  OrganizationRemoval,
  Effect.gen(function* () {
    const db = yield* Database;
    const billing = yield* Billing;
    const deletion = yield* OrganizationDeletion;

    const find = (id: string) =>
      Effect.gen(function* () {
        const [found] = yield* Effect.promise(() =>
          db.select().from(organization).where(eq(organization.id, id))
        );
        if (!found) {
          return yield* new HttpApiError.NotFound();
        }
        return found;
      });

    const remove = (id: string) =>
      Effect.gen(function* () {
        const found = yield* find(id);
        yield* billing.cancel({ id, name: found.name });
        yield* Effect.promise(() => deletion.beforeDelete(id));
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            await tx
              .update(session)
              .set({ activeOrganizationId: null })
              .where(eq(session.activeOrganizationId, id));
            await tx.delete(organization).where(eq(organization.id, id));
          })
        );
        yield* Effect.logInfo("organization removed").pipe(
          Effect.annotateLogs({ organizationId: id })
        );
      }).pipe(Effect.withSpan("OrganizationRemoval.remove"));

    const request = (member: Member, confirmation: string) =>
      Effect.gen(function* () {
        if (
          member.role !== "owner" ||
          !permits(member.role, { organization: ["delete"] }) ||
          member.agent
        ) {
          return yield* new HttpApiError.Forbidden();
        }
        yield* requireFreshSession(member).pipe(
          Effect.provideService(Database, db)
        );
        const found = yield* find(member.organizationId);
        if (confirmation !== found.name) {
          return yield* new OrganizationConfirmationMismatch();
        }
        yield* remove(member.organizationId);
      }).pipe(Effect.withSpan("OrganizationRemoval.request"));
    return OrganizationRemoval.of({ remove, request });
  })
);
