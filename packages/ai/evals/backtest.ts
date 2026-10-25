import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { CryptoLive } from "@avazal/crypto/layers";
import { mailScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { openRows, scopedKeyring } from "@avazal/crypto/scoped-keyring";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import {
  bodyCells,
  messageCells,
  messageRowId,
} from "@avazal/mail/sealed-rows";
import { parseAddress } from "@avazal/schema/recipient";
import { FetchHttpClient } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Clock, Config, Effect, Layer } from "effect";
import { displayName } from "../src/domain/address";
import { pickExamples } from "../src/domain/examples";
import { draftPrompt } from "../src/domain/prompt";
import type { PromptMessage } from "../src/domain/prompt-thread";
import { generateChecked } from "../src/services/draft-attempts";
import { DraftModelLive } from "../src/services/draft-model";

interface StoredRow {
  readonly account_id: string;
  readonly at: string;
  readonly from_address: Uint8Array;
  readonly id: string;
  readonly provider_message_id: string;
  readonly sealed_text: Uint8Array | null;
  readonly snippet: Uint8Array;
  readonly subject: Uint8Array;
  readonly thread_id: string;
  readonly to_address: Uint8Array;
}

interface Row {
  readonly account_id: string;
  readonly at: string;
  readonly from_address: string;
  readonly id: string;
  readonly snippet: string;
  readonly subject: string;
  readonly text: string;
  readonly thread_id: string;
  readonly to_address: string;
}

const MESSAGE_COLUMNS = sql.raw(
  "m.id, m.account_id, m.provider_message_id, m.thread_id, m.subject, m.from_address, m.to_address, m.internal_date AS at, m.snippet, b.sealed_text"
);

const openRow = (keys: ScopeKeys, row: StoredRow): Row => {
  const cells = messageCells.openSome(
    keys,
    messageRowId({
      accountId: row.account_id,
      providerMessageId: row.provider_message_id,
    }),
    {
      subject: row.subject,
      fromAddress: row.from_address,
      toAddress: row.to_address,
      snippet: row.snippet,
    }
  );
  return {
    id: row.id,
    account_id: row.account_id,
    thread_id: row.thread_id,
    at: row.at,
    subject: cells.subject,
    from_address: cells.fromAddress,
    to_address: cells.toAddress,
    snippet: cells.snippet,
    text:
      row.sealed_text === null
        ? cells.snippet
        : bodyCells.openSome(keys, row.id, { sealedText: row.sealed_text })
            .sealedText,
  };
};

const query = (run: (db: typeof Database.Service) => Promise<StoredRow[]>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* scopedKeyring(mailScope);
    const rows = yield* Effect.promise(() => run(db));
    return yield* openRows(keyring, rows, (row) => row.account_id, openRow);
  });

const sentReplies = (owner: string, limit: number) =>
  query((db) =>
    db
      .execute<StoredRow & Record<string, unknown>>(sql`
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
      .execute<StoredRow & Record<string, unknown>>(sql`
        SELECT ${MESSAGE_COLUMNS}
        FROM mail_messages m
        LEFT JOIN mail_message_bodies b ON b.message_id = m.id
        WHERE m.thread_id = ${reply.thread_id} AND m.internal_date < ${reply.at}
        ORDER BY m.internal_date`)
      .then((result) => result.rows)
  );

const otherReplies = (reply: Row) =>
  query((db) =>
    db
      .execute<StoredRow & Record<string, unknown>>(sql`
        SELECT ${MESSAGE_COLUMNS}
        FROM mail_messages m
        JOIN mail_message_bodies b ON b.message_id = m.id
        WHERE m.account_id = ${reply.account_id}
          AND m.thread_id <> ${reply.thread_id}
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
      const latestInbound = [...before]
        .reverse()
        .find((row) => parseAddress(row.from_address).email !== owner);
      const thread: PromptMessage[] = before.map((row) => ({
        at: new Date(row.at),
        from: row.from_address,
        fromOwner: parseAddress(row.from_address).email === owner,
        text: row.text,
      }));
      const candidates = (yield* otherReplies(reply)).map((row) => ({
        at: new Date(row.at),
        text: row.text,
        threadId: row.thread_id,
        to: row.to_address,
      }));
      const sender = parseAddress(latestInbound?.from_address ?? "");
      const examples = pickExamples(candidates, sender.email, null);
      const prompt = draftPrompt({
        examples,
        instructions: "",
        owner: { email: owner, name: ownerName },
        thread,
        timeZone: "UTC",
        today,
      });
      const outcome = yield* generateChecked(prompt, {
        offeredTimes: [],
        ownerName,
        ownerStatements: thread
          .filter((message) => message.fromOwner)
          .map((message) => message.text),
        signature: null,
        texts: [
          ...thread.map((message) => message.text),
          ...examples.map((example) => example.text),
        ],
      });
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
    Layer.mergeAll(DraftModelLive, CryptoLive).pipe(
      Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
    )
  ),
  Effect.provide(FetchHttpClient.layer),
  Effect.scoped,
  Effect.runPromise
);
