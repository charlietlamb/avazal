import { Option, Schema } from "effect";
import { SyncCursor } from "../../domain/cursor";
import type { AccountSyncState, ChangeBatch } from "../mail-store";

const decodeCursor = Schema.decodeUnknownOption(SyncCursor);
const HISTORY_ID = /^[1-9][0-9]{0,19}$/;
const INELIGIBLE = new Set(["SENT", "DRAFT", "SPAM", "TRASH"]);

export const inboundGmailAdditions = (
  { cursor, gmailAdditions, headers }: ChangeBatch,
  now: Date,
  state:
    | {
        cursor: unknown;
        provider: string;
        status: string;
        backfillCompletedAt: Date | null;
        disconnectStartedAt: Date | null;
        grantId: string | null;
        gmailGrantGeneration: string | null;
        organizationId: string;
        updatedAt: Date;
      }
    | undefined,
  account: AccountSyncState
) => {
  if (
    !gmailAdditions ||
    cursor?._tag !== "Gmail" ||
    state?.provider !== "gmail" ||
    state.status !== "Live" ||
    state.disconnectStartedAt !== null ||
    state.grantId === null ||
    state.grantId !== account.authAccountId ||
    state.gmailGrantGeneration === null ||
    state.gmailGrantGeneration !== account.gmailGrantGeneration ||
    state.organizationId !== account.organizationId ||
    state.updatedAt.getTime() !== account.updatedAt.getTime() ||
    state.backfillCompletedAt === null ||
    state.cursor == null
  ) {
    return;
  }
  const grantGeneration = state.gmailGrantGeneration;
  const before = Option.getOrUndefined(decodeCursor(state.cursor));
  if (before?._tag !== "Gmail" || before.historyId >= cursor.historyId) {
    return;
  }
  const liveSince = Math.max(
    state.backfillCompletedAt.getTime(),
    state.updatedAt.getTime()
  );
  return new Map(
    headers.flatMap(
      ({ providerMessageId, gmailHistoryId, labelIds, internalDate }) => {
        const id = gmailAdditions.get(providerMessageId);
        if (
          !(
            id &&
            id === gmailHistoryId &&
            HISTORY_ID.test(id) &&
            labelIds.includes("INBOX") &&
            internalDate.getTime() >= liveSince &&
            internalDate <= now
          ) ||
          labelIds.some((label) => INELIGIBLE.has(label))
        ) {
          return [];
        }
        const value = BigInt(id);
        return value > before.historyId && value <= cursor.historyId
          ? [[providerMessageId, { historyId: id, grantGeneration }] as const]
          : [];
      }
    )
  );
};
