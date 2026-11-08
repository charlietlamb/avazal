import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailOutbox } from "@avazal/db/schema";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import type { Session } from "@avazal/schema/principal";
import { and, eq, lt, lte, or } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { OutboxEntry } from "../../domain/outbox/outbox";
import { MailOutbox } from "../sealing/sealed-tables";

export type OutboxRow = typeof mailOutbox.$inferSelect;

const decodeEntry = Schema.decodeUnknownSync(OutboxEntry);
export const decodeOutboxId = Schema.decodeUnknownSync(OutboxId);

const due = (now: Date) =>
  and(eq(mailOutbox.status, "scheduled"), lte(mailOutbox.sendAt, now));

const leaseExpired = (leaseExpiredBefore: Date) =>
  and(
    eq(mailOutbox.status, "sending"),
    lt(mailOutbox.claimedAt, leaseExpiredBefore)
  );

export const claimable = (now: Date, leaseExpiredBefore: Date) =>
  or(due(now), leaseExpired(leaseExpiredBefore));

export const ownedBy = (owner: Session) =>
  and(
    eq(mailOutbox.organizationId, owner.organizationId),
    eq(mailOutbox.userId, owner.userId)
  );

export const makeOutboxReader = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  const query = <A>(name: string, run: () => Promise<A>) =>
    Effect.promise(run).pipe(Effect.withSpan(`OutboxRepository.${name}`));
  const many = (name: string, run: () => Promise<readonly OutboxRow[]>) =>
    query(name, run).pipe(
      Effect.flatMap((rows) => sealed.open(MailOutbox, rows)),
      Effect.map((rows) => rows.map((row) => decodeEntry(row)))
    );
  const first = (name: string, run: () => Promise<readonly OutboxRow[]>) =>
    Effect.map(many(name, run), (entries) => Option.fromNullable(entries[0]));
  return { db, first, many, query, sealed };
});
