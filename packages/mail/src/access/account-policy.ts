import type { ObjectPolicy } from "@avazal/access/policy";
import type { Database } from "@avazal/db/client";
import { mailAccount, member } from "@avazal/db/schema";
import type { GuardedKind } from "@avazal/schema/access/object-ref";
import {
  and,
  eq,
  exists,
  ne,
  type SQL,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import { alias, type PgColumn, type PgTable } from "drizzle-orm/pg-core";

export type AccountOwnedTable = PgTable &
  Readonly<Record<"accountId" | "id" | "organizationId", PgColumn>>;

const account = alias(mailAccount, "access_account");
const seat = alias(member, "access_member");

export const accountPolicy = <K extends GuardedKind>(
  db: typeof Database.Service,
  owned: AccountOwnedTable
): ObjectPolicy<K> => {
  const reachable = (id: SQLWrapper, ...conditions: SQL[]) =>
    exists(
      db
        .select({ one: sql`1` })
        .from(owned)
        .innerJoin(
          account,
          and(
            eq(account.id, owned.accountId),
            eq(account.organizationId, owned.organizationId)
          )
        )
        .innerJoin(
          seat,
          and(
            eq(seat.userId, account.userId),
            eq(seat.organizationId, account.organizationId)
          )
        )
        .where(
          and(
            eq(owned.id, id),
            ne(account.status, "Disconnected"),
            ...conditions
          )
        )
    );

  return {
    live: (id) => reachable(id),
    native: (holder, id) => ({
      manage: reachable(
        id,
        eq(account.userId, holder.userId),
        eq(seat.organizationId, holder.organizationId)
      ),
    }),
    organization: (id) =>
      sql`(${db
        .select({ organizationId: owned.organizationId })
        .from(owned)
        .where(eq(owned.id, id))})`,
  };
};
