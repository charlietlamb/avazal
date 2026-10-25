import { Database } from "@avazal/db/client";
import { composeDraft, mailAccount, mailOutbox } from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import { outboxCells } from "@avazal/mail/sealed-rows";
import { count, eq } from "drizzle-orm";
import { Chunk, Clock, Effect, Fiber, Option, TestClock } from "effect";
import { mailKeys } from "./sealed-mail";
import { wait } from "./worker-harness";

export const outboxRow = (id: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          accountId: mailOutbox.accountId,
          status: mailOutbox.status,
          attempts: mailOutbox.attempts,
          lastError: mailOutbox.lastError,
          sendAt: mailOutbox.sendAt,
          claimedAt: mailOutbox.claimedAt,
          settledAt: mailOutbox.settledAt,
          providerMessageId: mailOutbox.providerMessageId,
          providerThreadId: mailOutbox.providerThreadId,
          messageId: mailOutbox.messageId,
          createdAt: mailOutbox.createdAt,
          updatedAt: mailOutbox.updatedAt,
        })
        .from(mailOutbox)
        .where(eq(mailOutbox.id, id))
    );
    if (row === undefined) {
      return;
    }
    const keys = yield* mailKeys(row.accountId);
    return {
      ...row,
      ...outboxCells.openSome(keys, id, { lastError: row.lastError }),
    };
  });

export const outboxRowCount = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [row] = await db
        .select({ rows: count() })
        .from(mailOutbox)
        .where(eq(mailOutbox.accountId, accountId));
      return row?.rows ?? 0;
    })
  );

export const composeRow = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [row] = await db
        .select({
          to: composeDraft.to,
          cc: composeDraft.cc,
          bcc: composeDraft.bcc,
          subject: composeDraft.subject,
          body: composeDraft.body,
          fromAddress: composeDraft.fromAddress,
          outboxId: composeDraft.outboxId,
        })
        .from(composeDraft)
        .where(eq(composeDraft.id, id));
      return row;
    })
  );

export const accountStatus = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [row] = await db
        .select({ status: mailAccount.status })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId));
      return row?.status;
    })
  );

export const rawHeaders = (raw: string) =>
  (raw.split("\r\n\r\n")[0] ?? "").split("\r\n");

export const rawBody = (raw: string) =>
  raw.split("\r\n\r\n").slice(1).join("\r\n\r\n");

export const sentWithMessageId = (messageId: string) =>
  Effect.map(
    Effect.flatMap(GmailFake, (fake) => fake.sent()),
    (sent) => sent.filter((message) => message.messageId === messageId)
  );

export const gmailCalls = Effect.map(
  Effect.flatMap(GmailFake, (fake) => fake.requests()),
  (requests) =>
    requests
      .filter(
        ({ path }) =>
          path.endsWith("/messages/send") || path.endsWith("/messages")
      )
      .map(({ method, path, query }) => {
        const call = path.slice(path.lastIndexOf("/messages"));
        return query === ""
          ? `${method} ${call}`
          : `${method} ${call}${decodeURIComponent(query)}`;
      })
);

export const wakingSleeps = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const fiber = yield* Effect.fork(effect);
    for (;;) {
      yield* wait(10);
      const done = yield* Fiber.poll(fiber);
      if (Option.isSome(done)) {
        return yield* Fiber.join(fiber);
      }
      const due = Chunk.reduce(
        yield* TestClock.sleeps(),
        Number.POSITIVE_INFINITY,
        (earliest, at) => Math.min(earliest, at)
      );
      const now = yield* Clock.currentTimeMillis;
      if (Number.isFinite(due)) {
        yield* TestClock.adjust(Math.max(0, due - now));
      }
    }
  });
