import type { KeyScope } from "@avazal/crypto/scopes/scope";
import { holdsScope, scopeIdOf } from "@avazal/crypto/sealing/sealed-registry";
import type { AnySealedTable } from "@avazal/crypto/sealing/sealed-table";
import { columnOf } from "@avazal/crypto/sealing/sealed-table";
import {
  chatAccount,
  chatWorkspace,
  fileNode,
  mailMessage,
  mailMessageBody,
} from "@avazal/db/schema";
import { eq, getTableColumns, sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import type { PurgeTransaction } from "./purge-candidates";
import { SealedTablesRegistry } from "./sealed-registry";

export const PURGE_BATCH = 500;

const orderedTables = () => {
  const ordered: AnySealedTable[] = [];
  const visited = new Set<AnySealedTable>();
  const visit = (spec: AnySealedTable) => {
    if (visited.has(spec)) {
      return;
    }
    visited.add(spec);
    for (const child of SealedTablesRegistry.tables) {
      if (
        getTableConfig(child.table).foreignKeys.some(
          (key) =>
            key.reference().foreignTable === spec.table &&
            key.onDelete !== "set null"
        )
      ) {
        visit(child);
      }
    }
    ordered.push(spec);
  };
  for (const spec of SealedTablesRegistry.tables) {
    visit(spec);
  }
  return ordered;
};

const inScope = (spec: AnySealedTable, scope: KeyScope, id: string) => {
  if (
    scope.startsWith("chat:") &&
    !(spec.scope[0] in getTableColumns(spec.table))
  ) {
    return sql`${columnOf(spec.table, "accountId")} in (select ${chatAccount.id} from ${chatAccount} where ${chatAccount.workspaceId} = ${id})`;
  }
  if (spec.table === mailMessageBody) {
    return sql`${mailMessageBody.messageId} in (select ${mailMessage.id} from ${mailMessage} where ${mailMessage.accountId} = ${id})`;
  }
  return eq(columnOf(spec.table, spec.scope[0]), id);
};

export const purgeRows = async (tx: PurgeTransaction, scope: KeyScope) => {
  const id = scopeIdOf(scope);
  const counts: Record<string, number> = {};
  let remaining = false;
  if (scope.startsWith("org:")) {
    await tx
      .update(fileNode)
      .set({ parentId: null })
      .where(eq(fileNode.organizationId, id));
  }
  for (const spec of orderedTables()) {
    if (
      !holdsScope(spec.scope[1], scope) ||
      spec.table === chatWorkspace ||
      spec.name in counts
    ) {
      continue;
    }
    const predicate = inScope(spec, scope, id);
    const result = await tx.execute(sql`
      delete from ${spec.table} where ctid in (
        select ctid from ${spec.table} where ${predicate} limit ${PURGE_BATCH}
      ) returning 1
    `);
    const count = result.rowCount ?? 0;
    counts[spec.name] = count;
    remaining ||= count === PURGE_BATCH;
    if (remaining) {
      break;
    }
  }
  return { counts, remaining };
};
