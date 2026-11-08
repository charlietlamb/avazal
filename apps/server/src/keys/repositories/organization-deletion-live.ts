import { OrganizationDeletion } from "@avazal/auth/organizations/organization-deletion";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { chatScope, mailScope, orgScope } from "@avazal/crypto/scopes/scope";
import { Database } from "@avazal/db/client";
import { chatWorkspace, mailAccount } from "@avazal/db/schema";
import { eq } from "drizzle-orm";
import { Effect, Layer, Runtime } from "effect";

export const OrganizationDeletionLive = Layer.effect(
  OrganizationDeletion,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* Keyring;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());

    const scopesOf = (organizationId: string) =>
      Effect.promise(async () => {
        const workspaces = await db
          .select({ id: chatWorkspace.id })
          .from(chatWorkspace)
          .where(eq(chatWorkspace.organizationId, organizationId));
        const mailboxes = await db
          .select({ id: mailAccount.id })
          .from(mailAccount)
          .where(eq(mailAccount.organizationId, organizationId));
        return [
          orgScope(organizationId),
          ...workspaces.map((workspace) => chatScope(workspace.id)),
          ...mailboxes.map((mailbox) => mailScope(mailbox.id)),
        ];
      });

    const destroyAll = (organizationId: string) =>
      Effect.gen(function* () {
        const scopes = yield* scopesOf(organizationId);
        yield* Effect.forEach(scopes, keyring.destroy, { discard: true });
        yield* Effect.logInfo("organization keys destroyed").pipe(
          Effect.annotateLogs({ scopes: scopes.length })
        );
      }).pipe(
        Effect.withSpan("OrganizationDeletion.beforeDelete"),
        Effect.annotateLogs({ organizationId })
      );

    return OrganizationDeletion.of({
      beforeDelete: (organizationId) => run(destroyAll(organizationId)),
    });
  })
);
