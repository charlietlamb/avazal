import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database, DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import {
  mailComposeDraft,
  mailDraft,
  mailMessage,
  mailOutbox,
  mailThread,
} from "@avazal/db/schema";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import {
  ComposeDrafts,
  MailDrafts,
} from "@avazal/mail/repositories/sealing/sealed-drafts";
import {
  MailMessages,
  MailOutbox,
  MailThreads,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import { asc, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";

const SealedDatabase = WorkspaceCryptoLive.pipe(
  Layer.provideMerge(DatabaseLive),
  Layer.provide(DatabaseConfigLive)
);

const run = <A>(
  read: (
    db: typeof Database.Service,
    sealed: typeof SealedTables.Service
  ) => Effect.Effect<A>
) =>
  Effect.runPromise(
    Effect.gen(function* () {
      return yield* read(yield* Database, yield* SealedTables);
    }).pipe(Effect.provide(SealedDatabase), Effect.scoped)
  );

export const sentMessages = (subject: string) =>
  run((db, sealed) =>
    Effect.promise(() => db.select().from(mailMessage)).pipe(
      Effect.flatMap((rows) => sealed.open(MailMessages, rows)),
      Effect.map((rows) =>
        rows.filter(
          (row) =>
            row.subject === subject && row.providerLabels.includes("SENT")
        )
      )
    )
  );

export const outboxMessages = (subject: string) =>
  run((db, sealed) =>
    Effect.promise(() =>
      db.select().from(mailOutbox).orderBy(asc(mailOutbox.createdAt))
    ).pipe(
      Effect.flatMap((rows) => sealed.open(MailOutbox, rows)),
      Effect.map((rows) =>
        rows.filter((row) => row.message.subject === subject)
      )
    )
  );

export const replyDraftAttachments = (subject: string) =>
  run((db, sealed) =>
    Effect.promise(() =>
      db
        .select({
          id: mailDraft.id,
          accountId: mailDraft.accountId,
          attachments: mailDraft.attachments,
          providerThreadId: mailThread.providerThreadId,
          subject: mailThread.subject,
        })
        .from(mailDraft)
        .innerJoin(mailThread, eq(mailThread.id, mailDraft.threadId))
    ).pipe(
      Effect.flatMap((rows) => sealed.open(MailDrafts, rows)),
      Effect.flatMap((rows) => sealed.open(MailThreads, rows)),
      Effect.map((rows) =>
        rows
          .filter((row) => row.subject === `Re: ${subject}`)
          .flatMap((row) => row.attachments.map(({ filename }) => filename))
      )
    )
  );

export const composeSubjects = (subject: string) =>
  run((db, sealed) =>
    Effect.promise(() =>
      db
        .select({
          id: mailComposeDraft.id,
          accountId: mailComposeDraft.accountId,
          subject: mailComposeDraft.subject,
        })
        .from(mailComposeDraft)
    ).pipe(
      Effect.flatMap((rows) => sealed.open(ComposeDrafts, rows)),
      Effect.map((rows) =>
        rows.map((row) => row.subject).filter((found) => found === subject)
      )
    )
  );
