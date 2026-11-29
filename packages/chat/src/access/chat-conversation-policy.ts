import type { ObjectPolicy } from "@avazal/access/policy";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  member,
} from "@avazal/db/schema";
import type { Member } from "@avazal/schema/principal";
import {
  and,
  eq,
  exists,
  isNull,
  type SQL,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import { type AnyPgColumn, alias } from "drizzle-orm/pg-core";
import { Effect } from "effect";

interface AccountColumns {
  readonly organizationId: AnyPgColumn;
  readonly status: AnyPgColumn;
  readonly userId: AnyPgColumn;
}

export const liveAccount = (account: AccountColumns = chatAccount): SQL =>
  sql`(${account.status} = 'active' and exists (select 1 from ${member} where ${member.userId} = ${account.userId} and ${member.organizationId} = ${account.organizationId}))`;

const accountOf = (account: AccountColumns, owner: Member): SQL =>
  sql`(${account.userId} = ${owner.userId} and ${account.organizationId} = ${owner.organizationId} and ${liveAccount(account)})`;

const policyAccount = alias(chatAccount, "policy_account");
const policyMembership = alias(chatMembership, "policy_membership");
const policyConversation = alias(chatConversation, "policy_conversation");

export const chatConversationPolicy: Effect.Effect<
  ObjectPolicy<"ChatConversation">,
  never,
  Database
> = Effect.gen(function* () {
  const db = yield* Database;

  const joinedBy = (id: SQLWrapper, who: SQL) =>
    exists(
      db
        .select({ one: sql`1` })
        .from(policyMembership)
        .innerJoin(
          policyAccount,
          eq(policyAccount.id, policyMembership.accountId)
        )
        .where(
          and(
            sql`${policyMembership.conversationId} = ${id}`,
            isNull(policyMembership.leftAt),
            who
          )
        )
    );

  const openChannelFor = (owner: Member, id: SQLWrapper) =>
    exists(
      db
        .select({ one: sql`1` })
        .from(policyConversation)
        .innerJoin(
          policyAccount,
          eq(policyAccount.workspaceId, policyConversation.workspaceId)
        )
        .where(
          and(
            sql`${policyConversation.id} = ${id}`,
            eq(policyConversation.kind, "channel"),
            accountOf(policyAccount, owner)
          )
        )
    );

  const live = (id: SQLWrapper) => joinedBy(id, liveAccount(policyAccount));

  const native = (owner: Member, id: SQLWrapper) => ({
    view: openChannelFor(owner, id),
    reply: joinedBy(id, accountOf(policyAccount, owner)),
  });

  const organization = (id: SQLWrapper) =>
    sql`(${db
      .select({ organizationId: policyConversation.organizationId })
      .from(policyConversation)
      .where(sql`${policyConversation.id} = ${id}`)})`;

  return { live, native, organization };
});
