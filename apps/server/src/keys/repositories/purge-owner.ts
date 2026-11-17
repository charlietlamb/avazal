import type { KeyScope } from "@avazal/crypto/scopes/scope";
import { scopeIdOf } from "@avazal/crypto/sealing/sealed-registry";
import { chatAccount, chatWorkspace, mailAccount } from "@avazal/db/schema";
import { and, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { PurgeTransaction } from "./purge-candidates";

export const ownerIsDisconnected = async (
  tx: PurgeTransaction,
  scope: KeyScope
) => {
  const id = scopeIdOf(scope);
  if (scope.startsWith("mail:")) {
    const rows = await tx
      .select({ id: mailAccount.id })
      .from(mailAccount)
      .where(and(eq(mailAccount.id, id), isNotNull(mailAccount.authAccountId)));
    return rows.length === 0;
  }
  if (scope.startsWith("chat:")) {
    const rows = await tx
      .select({ id: chatAccount.id })
      .from(chatAccount)
      .where(
        and(eq(chatAccount.workspaceId, id), ne(chatAccount.status, "revoked"))
      );
    return rows.length === 0;
  }
  return true;
};

export const deleteScopeOwner = async (
  tx: PurgeTransaction,
  scope: KeyScope
) => {
  const id = scopeIdOf(scope);
  if (scope.startsWith("mail:")) {
    return (
      await tx
        .delete(mailAccount)
        .where(and(eq(mailAccount.id, id), isNull(mailAccount.authAccountId)))
        .returning({ id: mailAccount.id })
    ).length;
  }
  if (scope.startsWith("chat:")) {
    return (
      await tx
        .delete(chatWorkspace)
        .where(
          and(
            eq(chatWorkspace.id, id),
            sql`not exists (select 1 from ${chatAccount} where ${chatAccount.workspaceId} = ${id} and ${chatAccount.status} <> 'revoked')`
          )
        )
        .returning({ id: chatWorkspace.id })
    ).length;
  }
  return 0;
};
