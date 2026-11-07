import { chatMembership } from "@avazal/db/schema";
import { type AnyColumn, and, eq, isNull } from "drizzle-orm";

export interface MembershipFlags {
  readonly accountId: string | null;
  readonly leftAt: Date | null;
  readonly preview: boolean | null;
}

export const heldBy = (accountId: string | AnyColumn) =>
  and(eq(chatMembership.accountId, accountId), isNull(chatMembership.leftAt));

export const joinedMembership = and(
  isNull(chatMembership.leftAt),
  eq(chatMembership.preview, false)
);

export const isJoined = (membership: MembershipFlags) =>
  membership.accountId !== null &&
  membership.leftAt === null &&
  membership.preview === false;
