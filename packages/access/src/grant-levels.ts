import {
  accessGrant,
  chatAccount,
  chatMembership,
  member,
} from "@avazal/db/schema";
import { Level } from "@avazal/schema/access/level";
import type { GuardedKind } from "@avazal/schema/access/object-ref";
import type { Member, Principal } from "@avazal/schema/principal";
import { type SQL, type SQLWrapper, sql } from "drizzle-orm";
import { alias, type PgTable } from "drizzle-orm/pg-core";
import { Context, Layer } from "effect";

export interface GrantLevelsShape {
  readonly level: (
    principal: Principal,
    kind: GuardedKind,
    id: SQLWrapper
  ) => SQL;
}

export class GrantLevels extends Context.Tag("@avazal/access/GrantLevels")<
  GrantLevels,
  GrantLevelsShape
>() {}

const NO_LEVEL = sql`null::text`;

export const NoGrantsLive = Layer.succeed(GrantLevels, {
  level: () => NO_LEVEL,
});

const aliased = <T extends PgTable>(table: T, name: string) =>
  [alias(table, name), sql`${table} as ${sql.identifier(name)}`] as const;

const [grant, fromGrant] = aliased(accessGrant, "grant_match");
const [grantMember, fromMember] = aliased(member, "grant_member");
const [grantAccount, fromAccount] = aliased(chatAccount, "grant_account");
const [grantMembership, fromMembership] = aliased(
  chatMembership,
  "grant_membership"
);
const RANK = sql`array_position(${sql.param([...Level.literals])}::text[], ${grant.level})`;

const liveMember = (principal: Member) =>
  sql`exists (select 1 from ${fromMember} where ${grantMember.id} = ${principal.memberId} and ${grantMember.organizationId} = ${principal.organizationId} and ${grantMember.userId} = ${principal.userId})`;

const inChannel = (principal: Member) =>
  sql`exists (select 1 from ${fromMembership} inner join ${fromAccount} on ${grantAccount.id} = ${grantMembership.accountId} where ${grantMembership.conversationId} = ${grant.granteeConversationId} and ${grantMembership.leftAt} is null and ${grantAccount.userId} = ${principal.userId} and ${grantAccount.organizationId} = ${grant.organizationId} and ${grantAccount.status} = 'active')`;

const memberGrant = (principal: Member, id: SQLWrapper) =>
  sql`(select ${grant.level} from ${fromGrant} where ${grant.objectId} = ${id} and ${grant.revokedAt} is null and ${grant.organizationId} = ${principal.organizationId} and ${liveMember(principal)} and (${grant.granteeUserId} = ${principal.userId} or ${grant.granteeKey} = '' or ${inChannel(principal)}) order by ${RANK} desc limit 1)`;

export const GrantLevelsLive = Layer.succeed(GrantLevels, {
  level: (principal, kind, id) =>
    principal._tag === "Member" && kind !== "ChatConversation"
      ? memberGrant(principal, id)
      : NO_LEVEL,
});
