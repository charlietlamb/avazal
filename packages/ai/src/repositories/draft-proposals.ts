import type { Database } from "@avazal/db/client";
import { mailAccount, mailDraft } from "@avazal/db/schema";
import { toMailAccountId } from "@avazal/mail/account";
import { DraftId, type ProposedSlot } from "@avazal/schema/mail-ai";
import { ProposedSlots } from "@avazal/schema/meeting";
import { and, eq, isNotNull } from "drizzle-orm";
import { Schema } from "effect";
import { appendDraftEvent, type DraftRef } from "./draft-events";

type Db = typeof Database.Service;

export interface OpenProposal extends DraftRef {
  readonly proposedSlots: ProposedSlots;
  readonly userId: string;
}

export interface TakenWrite {
  readonly draft: OpenProposal;
  readonly now: Date;
  readonly taken: readonly ProposedSlot[];
}

const decode = Schema.decodeUnknownSync(ProposedSlots);
const decodeDraftId = Schema.decodeUnknownSync(DraftId);
const encode = Schema.encodeSync(ProposedSlots);

const isReady = eq(mailDraft.statusTag, "Ready");

export const openProposals = (db: Db, accountId: string) =>
  db
    .select({
      id: mailDraft.id,
      accountId: mailDraft.accountId,
      organizationId: mailDraft.organizationId,
      threadId: mailDraft.threadId,
      userId: mailAccount.userId,
      proposedSlots: mailDraft.proposedSlots,
    })
    .from(mailDraft)
    .innerJoin(mailAccount, eq(mailAccount.id, mailDraft.accountId))
    .where(
      and(
        eq(mailDraft.accountId, accountId),
        isReady,
        isNotNull(mailDraft.proposedSlots)
      )
    )
    .then((rows) =>
      rows.map(
        (row): OpenProposal => ({
          ...row,
          id: decodeDraftId(row.id),
          accountId: toMailAccountId(row.accountId),
          proposedSlots: decode(row.proposedSlots),
        })
      )
    );

export const markTaken = (db: Db, write: TakenWrite) =>
  db.transaction(async (tx) => {
    const updated = await tx
      .update(mailDraft)
      .set({
        proposedSlots: encode({
          ...write.draft.proposedSlots,
          taken: write.taken,
        }),
        updatedAt: write.now,
      })
      .where(and(eq(mailDraft.id, write.draft.id), isReady))
      .returning({ id: mailDraft.id });
    if (updated.length === 0) {
      return false;
    }
    await appendDraftEvent(tx, write.draft, "draft.changed", write.now);
    return true;
  });
