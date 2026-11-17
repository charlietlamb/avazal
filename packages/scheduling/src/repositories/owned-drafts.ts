import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailDraft, mailThread } from "@avazal/db/schema";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import { MailThreads } from "@avazal/mail/repositories/sealing/sealed-tables";
import { connectedViewerAccountIds } from "@avazal/mail/repositories/viewer";
import type {
  ProposedSlots,
  StoredAcceptance,
} from "@avazal/schema/calendar/meeting";
import type { Session } from "@avazal/schema/principal";
import { and, eq, inArray } from "drizzle-orm";
import { type Cause, Effect } from "effect";

type Db = typeof Database.Service;

const readOwnedDraft = async (db: Db, viewer: Session, draftId: string) => {
  const [draft] = await db
    .select({
      id: mailDraft.id,
      organizationId: mailDraft.organizationId,
      proposedSlots: mailDraft.proposedSlots,
      acceptance: mailDraft.acceptance,
      accountId: mailDraft.accountId,
      providerThreadId: mailThread.providerThreadId,
      subject: mailThread.subject,
    })
    .from(mailDraft)
    .innerJoin(mailThread, eq(mailThread.id, mailDraft.threadId))
    .where(
      and(
        eq(mailDraft.id, draftId),
        inArray(mailDraft.accountId, connectedViewerAccountIds(db, viewer))
      )
    )
    .limit(1);
  return draft;
};

type StoredDraft = NonNullable<Awaited<ReturnType<typeof readOwnedDraft>>>;

interface OwnedDraft
  extends Omit<StoredDraft, "acceptance" | "proposedSlots" | "subject"> {
  readonly acceptance: StoredAcceptance | null;
  readonly proposedSlots: ProposedSlots | null;
  readonly subject: string;
}

export type OwnedDrafts = (
  viewer: Session,
  draftId: string
) => Effect.Effect<OwnedDraft, Cause.NoSuchElementException>;

export const ownedDrafts: Effect.Effect<
  OwnedDrafts,
  never,
  Database | SealedTables
> = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (viewer, draftId) =>
    Effect.promise(() => readOwnedDraft(db, viewer, draftId)).pipe(
      Effect.flatMap((draft) =>
        draft === undefined
          ? Effect.succeed([])
          : sealed.open(MailThreads, [draft])
      ),
      Effect.flatMap((rows) => sealed.open(MailDrafts, rows)),
      Effect.flatMap((opened) => Effect.fromNullable(opened[0]))
    );
});
