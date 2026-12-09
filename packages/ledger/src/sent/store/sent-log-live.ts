import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { sql } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { hashedId } from "../../store/event-version";
import { textArray } from "../../store/pg-array";
import { storeCall } from "../../store/store-call";
import { linkKinds } from "../link-kinds";
import { SentLog } from "../sent-log";

const encoder = new TextEncoder();

export const SentLogLive = Layer.effect(
  SentLog,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const cipher = yield* Cipher;

    return SentLog.of({
      record: (entry) =>
        Effect.gen(function* () {
          const { orgId, sourceId, channel, text } = entry;
          const millis = yield* Clock.currentTimeMillis;
          const id = hashedId(
            "bot",
            orgId,
            sourceId,
            channel,
            entry.ts ?? millis,
            text
          );
          const body = yield* cipher.seal(
            ledgerScope(orgId, sourceId),
            `ledger.bot_messages:${orgId}:${id}`,
            encoder.encode(text)
          );
          yield* storeCall(() =>
            db.execute(sql`
              insert into ledger.bot_messages
                (org_id, id, person_id, reason, refs, source_id, channel, ts, thread_ts, links, chars, body, sent_at)
              values (${orgId}, ${id}, ${entry.personId ?? null}, ${entry.reason},
                ${textArray(entry.refs ?? [])}, ${sourceId}, ${channel}, ${entry.ts ?? null},
                ${entry.threadTs ?? null}, ${textArray(linkKinds(text))}, ${text.length},
                ${Buffer.from(body)}, ${new Date(millis)})
              on conflict do nothing`)
          );
        }).pipe(
          Effect.catchAllCause((cause) =>
            Effect.logWarning("sent log failed to record a message", cause)
          ),
          Effect.withSpan("SentLog.record", {
            attributes: { orgId: entry.orgId, reason: entry.reason },
          })
        ),
    });
  })
);
