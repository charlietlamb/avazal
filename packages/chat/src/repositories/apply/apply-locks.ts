import { chatWorkspace } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { eq, sql } from "drizzle-orm";
import { type ChatChange, conversationRefs } from "../../domain/changes";
import type { Tx } from "../db/tx";

const LOCK_BUCKETS = 256;
const WORKSPACE_REF = "";

const LOCK_FREE = new Set<ChatChange["_tag"]>([
  "ConversationUpserted",
  "ConversationMemberSet",
  "MessagePinned",
  "ReactionRemoved",
  "ReadCursorSet",
  "ThreadStateSet",
  "MutedSet",
  "MemberUpserted",
  "OrgUpserted",
  "EmojiChanged",
  "FileUpserted",
  "FileDeleted",
  "PresenceSeen",
  "WorkspaceRevoked",
]);

const lockRefs = (changes: readonly ChatChange[]) => [
  ...new Set(
    changes.flatMap((change) => {
      if (LOCK_FREE.has(change._tag)) {
        return [];
      }
      const refs = conversationRefs(change);
      return refs.length === 0 ? [WORKSPACE_REF] : refs;
    })
  ),
];

export type MeasureLock = (query: () => PromiseLike<unknown>) => Promise<void>;

export const lockConversations = async (
  tx: Tx,
  workspaceId: ChatWorkspaceId,
  changes: readonly ChatChange[],
  measureLock: MeasureLock
) => {
  const refs = lockRefs(changes);
  if (refs.length === 0) {
    return;
  }
  await measureLock(() =>
    tx.execute(
      sql`select pg_advisory_xact_lock(key) from (select distinct hashtextextended(${workspaceId} || ':' || (hashtext(ref) & ${LOCK_BUCKETS - 1}), 0) as key from unnest(${sql.param(refs)}::text[]) as ref order by key) as keys`
    )
  );
};

export const organizationOf = async (tx: Tx, workspaceId: ChatWorkspaceId) => {
  const [workspace] = await tx
    .select({ organizationId: chatWorkspace.organizationId })
    .from(chatWorkspace)
    .where(eq(chatWorkspace.id, workspaceId));
  return workspace?.organizationId;
};
