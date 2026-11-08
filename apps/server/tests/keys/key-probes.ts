import type { KeyScope } from "@avazal/crypto/scopes/scope";
import { Database } from "@avazal/db/client";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { messagesOf } from "../security/sealed-mail";
import { accountState, connectWithSession } from "../worker/worker-harness";

export const keysOf = (scope: KeyScope) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ id: string; retired: boolean; destroyed: boolean }>(
        sql`SELECT id, retired_at IS NOT NULL AS retired, destroyed_at IS NOT NULL AS destroyed FROM data_keys WHERE scope = ${scope} ORDER BY version`
      )
    )
  ).pipe(Effect.map((result) => result.rows));

export const destroyedFlags = (scope: KeyScope) =>
  Effect.map(keysOf(scope), (rows) => rows.map((row) => row.destroyed));

export const rawMessages = (accountId: MailAccountId, keyId?: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ count: number }>(
        keyId === undefined
          ? sql`SELECT count(*)::int AS count FROM mail_messages WHERE account_id = ${accountId}`
          : sql`SELECT count(*)::int AS count FROM mail_messages WHERE account_id = ${accountId} AND substring(subject from 2 for 16) = decode(${keyId.replaceAll("-", "")}, 'hex')`
      )
    )
  ).pipe(Effect.map((result) => result.rows[0]?.count ?? -1));

export const syncedMailbox = (slug: string, subjects: readonly string[]) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    const connected = yield* connectWithSession(slug);
    yield* eventually(
      accountState(connected.accountId),
      (state) => state?.status === "Live"
    );
    let historyId = "";
    for (const subject of subjects) {
      const received = yield* fake.deliver({
        from: "Maya Lin <maya@fund.example>",
        to: `Owner <${fake.emailAddress}>`,
        subject,
        text: `${subject} body`,
        snippet: `${subject} snippet`,
        labelIds: ["INBOX"],
      });
      historyId = String(received.historyId);
    }
    yield* (yield* MailJobs).enqueue({
      _tag: "Sync",
      accountId: connected.accountId,
      historyId,
    });
    yield* eventually(
      messagesOf(connected.accountId),
      (rows) => rows.length === subjects.length
    );
    return connected;
  });
