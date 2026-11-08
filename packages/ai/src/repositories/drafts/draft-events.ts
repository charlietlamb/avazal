import { appendEvents, type Tx } from "@avazal/mail/repositories/sync/events";
import type { DraftId } from "@avazal/schema/mail/ai";
import type { MailAccountId } from "@avazal/schema/mail/events";

export interface DraftRef {
  readonly accountId: MailAccountId;
  readonly id: DraftId;
  readonly organizationId: string;
  readonly threadId: string;
}

export const appendDraftEvent = (
  tx: Tx,
  draft: Omit<DraftRef, "id">,
  type: "draft.ready" | "draft.changed",
  now: Date
) =>
  appendEvents(
    tx,
    { accountId: draft.accountId, organizationId: draft.organizationId },
    [{ _tag: type, accountId: draft.accountId, threadId: draft.threadId }],
    now
  );
