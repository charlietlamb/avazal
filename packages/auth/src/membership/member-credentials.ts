import type { Database } from "@avazal/db/client";
import {
  oauthAccessToken,
  oauthConsent,
  oauthRefreshToken,
} from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";
import { deleteOrganizationKeys } from "../agents/agent-key-rows";
import type { MemberRef } from "./member-lifecycle";

type Db = typeof Database.Service;

const grantedIn = (
  table: typeof oauthAccessToken | typeof oauthRefreshToken,
  { organizationId, userId }: MemberRef
) => and(eq(table.userId, userId), eq(table.referenceId, organizationId));

export const deleteMemberCredentials = async (db: Db, departed: MemberRef) => {
  await deleteOrganizationKeys(db, departed.userId, departed.organizationId);
  await db.transaction(async (tx) => {
    await tx
      .delete(oauthAccessToken)
      .where(grantedIn(oauthAccessToken, departed));
    await tx
      .delete(oauthRefreshToken)
      .where(grantedIn(oauthRefreshToken, departed));
    await tx
      .delete(oauthConsent)
      .where(
        and(
          eq(oauthConsent.userId, departed.userId),
          eq(oauthConsent.referenceId, departed.organizationId)
        )
      );
  });
};
