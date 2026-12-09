import { mailAccount, account as oauthAccount } from "@avazal/db/schema";
import { eq } from "drizzle-orm";
import type { SyncCursor } from "../../domain/cursor";
import type { AccountSyncState } from "../mail-store";
import { lockAccount, type Tx } from "./events";
import { gmailGrant } from "./gmail-grant";

export const lockChangeState = async (
  tx: Tx,
  account: AccountSyncState,
  cursor: SyncCursor | undefined
) => {
  if (cursor?._tag === "Gmail" && account.authAccountId) {
    await tx
      .select({ id: oauthAccount.id })
      .from(oauthAccount)
      .where(eq(oauthAccount.id, account.authAccountId))
      .for("share");
  }
  await lockAccount(tx, account.accountId);
  if (!cursor) {
    return;
  }
  const [state] = await tx
    .select({
      cursor: mailAccount.syncCursor,
      provider: mailAccount.provider,
      status: mailAccount.status,
      backfillCompletedAt: mailAccount.backfillCompletedAt,
      authAccountId: mailAccount.authAccountId,
      disconnectStartedAt: mailAccount.disconnectStartedAt,
      grantId: oauthAccount.id,
      gmailGrantGeneration: oauthAccount.gmailGrantGeneration,
      organizationId: mailAccount.organizationId,
      updatedAt: mailAccount.updatedAt,
    })
    .from(mailAccount)
    .leftJoin(oauthAccount, gmailGrant)
    .where(eq(mailAccount.id, account.accountId));
  return cursor._tag === "Gmail" &&
    (!state ||
      state.authAccountId !== account.authAccountId ||
      state.gmailGrantGeneration !== account.gmailGrantGeneration)
    ? ("stale-grant" as const)
    : state;
};
