import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database, DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import {
  MailBodies,
  MailMessages,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { FetchHttpClient } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Clock, Config, Effect, Layer, Schema } from "effect";
import { displayName } from "../src/domain/address";
import { draftRequest } from "../src/domain/drafts/draft-request";
import { pickExamples } from "../src/domain/prompts/examples";
import { toPromptMessage } from "../src/domain/prompts/prompt-thread";
import { generateChecked } from "../src/services/drafts/draft-attempts";
import { DraftModelLive } from "../src/services/drafts/draft-model";

const StoredRow = Schema.Struct({
  accountId: Schema.String,
  at: Schema.DateFromSelf,
  fromAddress: Schema.Uint8ArrayFromSelf,
  id: Schema.String,
  messageId: Schema.NullOr(Schema.String),
  providerMessageId: Schema.String,
  sealedText: Schema.NullOr(Schema.Uint8ArrayFromSelf),
  snippet: Schema.Uint8ArrayFromSelf,
  subject: Schema.Uint8ArrayFromSelf,
  threadId: Schema.String,
  toAddress: Schema.Uint8ArrayFromSelf,
});

const decodeRows = Schema.decodeUnknown(Schema.Array(StoredRow));

const MESSAGE_COLUMNS = sql.raw(
  'm.id, m.account_id AS "accountId", m.provider_message_id AS "providerMessageId", m.thread_id AS "threadId", m.subject, m.from_address AS "fromAddress", m.to_address AS "toAddress", m.internal_date AS at, m.snippet, b.message_id AS "messageId", b.sealed_text AS "sealedText"'
);

const query = (run: (db: typeof Database.Service) => Promise<unknown>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const stored = yield* decodeRows(yield* Effect.promise(() => run(db))).pipe(
      Effect.orDie
    );
    const rows = yield* sealed.open(
      MailBodies,
      yield* sealed.open(MailMessages, stored)
    );
    return rows.map((row) => ({ ...row, text: row.sealedText ?? row.snippet }));
  });

type Row = Effect.Effect.Success<ReturnType<typeof query>>[number];

const sentReplies = (owner: string, limit: number) =>
  query((db) =>
    db
      .execute(sql`
        SELECT DISTINCT ON (m.thread_id) ${MESSAGE_COLUMNS}
        FROM mail_messages m
        JOIN mail_message_bodies b ON b.message_id = m.id
        JOIN mail_accounts a ON a.id = m.account_id
        WHERE a.email = ${owner}
          AND 'SENT' = ANY(m.provider_labels)
          AND EXISTS (
            SELECT 1 FROM mail_messages i
            WHERE i.thread_id = m.thread_id
              AND i.internal_date < m.internal_date
              AND NOT 'SENT' = ANY(i.provider_labels)
          )
        ORDER BY m.thread_id, m.internal_date DESC
        LIMIT ${limit}`)
      .then((result) => result.rows)
  );

const threadBefore = (reply: Row) =>
  query((db) =>
    db
      .execute(sql`
        SELECT ${MESSAGE_COLUMNS}
        FROM mail_messages m
        LEFT JOIN mail_message_bodies b ON b.message_id = m.id
        WHERE m.thread_id = ${reply.threadId} AND m.internal_date < ${reply.at}
        ORDER BY m.internal_date`)
      .then((result) => result.rows)
  );

const otherReplies = (reply: Row) =>
  query((db) =>
    db
      .execute(sql`
        SELECT ${MESSAGE_COLUMNS}
        FROM mail_messages m
        JOIN mail_message_bodies b ON b.message_id = m.id
        WHERE m.account_id = ${reply.accountId}
          AND m.thread_id <> ${reply.threadId}
          AND 'SENT' = ANY(m.provider_labels)
        ORDER BY m.internal_date DESC
        LIMIT 30`)
      .then((result) => result.rows)
  );

const quote = (text: string) =>
  text
    .trim()
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

const program = Effect.gen(function* () {
  const owner = yield* Config.string("BACKTEST_OWNER");
  const ownerEmail = owner.toLowerCase();
  const ownerName = yield* Config.string("BACKTEST_OWNER_NAME").pipe(
    Config.withDefault("")
  );
  const out = yield* Config.string("BACKTEST_OUT");
  const limit = yield* Config.integer("BACKTEST_LIMIT").pipe(
    Config.withDefault(20)
  );
  const today = new Date(yield* Clock.currentTimeMillis);
  const replies = yield* sentReplies(owner, limit);
  const sections = yield* Effect.forEach(replies, (reply) =>
    Effect.gen(function* () {
      const before = yield* threadBefore(reply);
      const fromOwner = (row: Row) =>
        parseAddress(row.fromAddress).email.toLowerCase() === ownerEmail;
      const latestInbound = before.findLast((row) => !fromOwner(row));
      const thread = before.map((row) =>
        toPromptMessage({
          at: row.at,
          fromAddress: row.fromAddress,
          fromOwner: fromOwner(row),
          text: row.text,
        })
      );
      const candidates = (yield* otherReplies(reply)).map((row) => ({
        at: row.at,
        text: row.text,
        threadId: row.threadId,
        to: row.toAddress,
      }));
      const sender = parseAddress(latestInbound?.fromAddress ?? "");
      const examples = pickExamples(candidates, sender.email, null);
      const outcome = yield* generateChecked(
        draftRequest({
          examples,
          instructions: "",
          owner: { email: owner, name: ownerName },
          thread,
          timeZone: "UTC",
          today,
          signature: null,
          subject: reply.subject,
        })
      );
      const sent = reply.text;
      const drafted =
        outcome._tag === "Accepted"
          ? [
              outcome.draft.body,
              ...outcome.draft.gaps.map(
                (gap) => `gap ${gap.id}: ${gap.label} (${gap.question})`
              ),
            ].join("\n")
          : `Failed: ${outcome.reason}`;
      return [
        `## ${reply.subject}`,
        "",
        `To ${displayName(sender)}. ${examples.length} voice examples.`,
        "",
        "**Last inbound**",
        "",
        quote(thread.at(-1)?.text.slice(0, 1200) ?? ""),
        "",
        "**What was sent**",
        "",
        quote(sent.slice(0, 1500)),
        "",
        "**Draft**",
        "",
        quote(drafted),
        "",
      ].join("\n");
    })
  );
  yield* Effect.promise(() => mkdir(dirname(out), { recursive: true }));
  yield* Effect.promise(() =>
    writeFile(
      out,
      [
        `# Draft backtest for ${owner}`,
        "",
        `${replies.length} real sent replies, each hidden and redrafted from the thread before it. Generated ${today.toISOString()}. Keep this file out of git.`,
        "",
        ...sections,
      ].join("\n")
    )
  );
  process.stdout.write(`backtest: ${replies.length} replies -> ${out}\n`);
});

program.pipe(
  Effect.provide(
    Layer.mergeAll(DraftModelLive, WorkspaceCryptoLive).pipe(
      Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
    )
  ),
  Effect.provide(FetchHttpClient.layer),
  Effect.scoped,
  Effect.runPromise
);
