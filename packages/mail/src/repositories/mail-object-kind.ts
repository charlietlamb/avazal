import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailMessage, mailThread } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { objectKind } from "@avazal/schema/refs/object-kinds";
import { type RefKey, refKey } from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { gmailMessageUrl } from "@avazal/schema/refs/parsers/gmail";
import { typeAheadQuery } from "@avazal/schema/refs/title-match";
import { and, asc, desc, eq, inArray, or, type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";
import { MailMessages, MailThreads } from "./sealing/sealed-tables";
import { viewerAccountIds } from "./viewer";

type MailThreadId = Extract<ObjectSummary, { _tag: "MailThread" }>["id"];

const SEARCH_OVERFETCH = 4;

export const makeMailObjectKind = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;

  const accountsOf = (viewer: Session) =>
    Effect.promise(() => viewerAccountIds(db, viewer)).pipe(
      Effect.map((rows) => rows.map(({ id }) => id))
    );

  const threadOfMessage = (accounts: readonly string[], rfc822Id: string) =>
    Effect.forEach(accounts, (accountId) =>
      sealed.lookup(MailMessages, "rfc822Lookup", accountId, rfc822Id)
    ).pipe(
      Effect.flatMap((matches) =>
        Effect.promise(() =>
          db
            .select({ threadId: mailMessage.threadId })
            .from(mailMessage)
            .where(
              and(inArray(mailMessage.accountId, accounts), or(...matches))
            )
            .orderBy(asc(mailMessage.internalDate))
            .limit(1)
        )
      ),
      Effect.map(([row]) => row?.threadId)
    );

  const threads = (accounts: readonly string[], match: SQL) =>
    Effect.promise(() =>
      db
        .select({
          id: mailThread.id,
          accountId: mailThread.accountId,
          providerThreadId: mailThread.providerThreadId,
          subject: mailThread.subject,
          lastMessageAt: mailThread.lastMessageAt,
        })
        .from(mailThread)
        .where(and(inArray(mailThread.accountId, accounts), match))
    ).pipe(Effect.flatMap((rows) => sealed.open(MailThreads, rows)));

  const firstMessageIds = (threadIds: readonly string[]) =>
    Effect.promise(() =>
      db
        .selectDistinctOn([mailMessage.threadId], {
          threadId: mailMessage.threadId,
          accountId: mailMessage.accountId,
          providerMessageId: mailMessage.providerMessageId,
          headers: mailMessage.headers,
        })
        .from(mailMessage)
        .where(inArray(mailMessage.threadId, threadIds))
        .orderBy(mailMessage.threadId, asc(mailMessage.internalDate))
    ).pipe(
      Effect.flatMap((rows) => sealed.open(MailMessages, rows)),
      Effect.map(
        (rows) =>
          new Map(
            rows.flatMap(({ threadId, headers }) => {
              const messageId = headers["message-id"]?.trim();
              return messageId ? [[threadId, messageId] as const] : [];
            })
          )
      )
    );

  const threadsMatching = (viewer: Session, text: string, limit: number) =>
    Effect.gen(function* () {
      const accounts = yield* accountsOf(viewer);
      const wanted = typeAheadQuery(text);
      const matches = yield* Effect.forEach(accounts, (accountId) =>
        sealed
          .match(MailMessages, accountId, wanted)
          .pipe(
            Effect.map((match) =>
              and(eq(mailMessage.accountId, accountId), match)
            )
          )
      );
      const rows =
        matches.length === 0
          ? []
          : yield* Effect.promise(() =>
              db
                .select({ threadId: mailMessage.threadId })
                .from(mailMessage)
                .where(or(...matches))
                .orderBy(desc(mailMessage.internalDate))
                .limit(limit * SEARCH_OVERFETCH)
            );
      return [...new Set(rows.map(({ threadId }) => threadId))]
        .slice(0, limit)
        .map((id) => id as MailThreadId);
    }).pipe(Effect.withSpan("MailObjectKind.search"));

  const kind = objectKind({
    prefix: "mthr",
    search: threadsMatching,
    tags: ["MailMessage", "MailThread"],
    resolve: (viewer, refs) =>
      Effect.gen(function* () {
        const accounts = yield* accountsOf(viewer);
        if (accounts.length === 0) {
          return new Map<RefKey, ObjectSummary>();
        }
        const byMessage = yield* Effect.forEach(
          refs.flatMap((ref) => (ref._tag === "MailMessage" ? [ref] : [])),
          (ref) =>
            threadOfMessage(accounts, ref.rfc822Id).pipe(
              Effect.map((threadId) => [refKey(ref), threadId] as const)
            ),
          { concurrency: "unbounded" }
        );
        const ids = [
          ...refs.flatMap((ref) => (ref._tag === "Avazal" ? [ref.id] : [])),
          ...byMessage.flatMap(([, threadId]) => threadId ?? []),
        ];
        const providerIds = refs.flatMap((ref) =>
          ref._tag === "MailThread" ? [ref.threadId] : []
        );
        const found = yield* threads(
          accounts,
          or(
            inArray(mailThread.id, ids),
            inArray(mailThread.providerThreadId, providerIds)
          ) ?? sql`false`
        );
        const messageIds = yield* firstMessageIds(found.map(({ id }) => id));
        const byId = new Map<string, ObjectSummary>();
        const byProviderId = new Map<string, ObjectSummary>();
        for (const row of found) {
          const id = row.id as MailThreadId;
          const messageId = messageIds.get(row.id);
          const summary: ObjectSummary = {
            _tag: "MailThread",
            id,
            url:
              messageId === undefined
                ? objectUrl(id)
                : gmailMessageUrl(messageId),
            title: row.subject,
            lastAt: row.lastMessageAt,
          };
          byId.set(row.id, summary);
          byProviderId.set(row.providerThreadId, summary);
        }
        const messageThreads = new Map(byMessage);
        const summaryOf = (ref: (typeof refs)[number]) => {
          switch (ref._tag) {
            case "MailThread":
              return byProviderId.get(ref.threadId);
            case "Avazal":
              return byId.get(ref.id);
            default: {
              const threadId = messageThreads.get(refKey(ref));
              return threadId === undefined ? undefined : byId.get(threadId);
            }
          }
        };
        return new Map(
          refs.flatMap((ref) => {
            const summary = summaryOf(ref);
            return summary === undefined ? [] : [[refKey(ref), summary]];
          })
        );
      }).pipe(Effect.withSpan("MailObjectKind.resolve")),
  });
  return kind;
});
