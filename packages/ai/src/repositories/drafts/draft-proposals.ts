import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailAccount, mailDraft } from "@avazal/db/schema";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import { lockAccount } from "@avazal/mail/repositories/sync/events";
import type { ProposedSlots } from "@avazal/schema/calendar/meeting";
import { DraftId, type ProposedSlot } from "@avazal/schema/mail/ai";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { and, eq, isNotNull } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { sealOne } from "../sealing/seal-one";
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

const decodeDraftId = Schema.decodeUnknownSync(DraftId);

const isReady = eq(mailDraft.statusTag, "Ready");

export const openProposals = (
  db: Db,
  sealed: SealedTablesShape,
  accountId: string
) =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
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
    );
    const opened = yield* sealed.open(MailDrafts, rows);
    return opened.flatMap((row): OpenProposal[] =>
      row.proposedSlots === null
        ? []
        : [
            {
              ...row,
              id: decodeDraftId(row.id),
              accountId: toMailAccountId(row.accountId),
              proposedSlots: row.proposedSlots,
            },
          ]
    );
  });

export const markTaken = (
  db: Db,
  sealed: SealedTablesShape,
  write: TakenWrite
) =>
  Effect.gen(function* () {
    const cells = yield* sealOne(sealed, MailDrafts, {
      id: write.draft.id,
      accountId: write.draft.accountId,
      proposedSlots: { ...write.draft.proposedSlots, taken: write.taken },
    });
    return yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await lockAccount(tx, write.draft.accountId);
        const updated = await tx
          .update(mailDraft)
          .set({ proposedSlots: cells.proposedSlots, updatedAt: write.now })
          .where(and(eq(mailDraft.id, write.draft.id), isReady))
          .returning({ id: mailDraft.id });
        if (updated.length === 0) {
          return false;
        }
        await appendDraftEvent(tx, write.draft, "draft.changed", write.now);
        return true;
      })
    );
  });
