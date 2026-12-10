import { writeFileSync } from "node:fs";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { drizzle } from "drizzle-orm/node-postgres";
import { DateTime, Effect, Either, Layer } from "effect";
import { Client } from "pg";
import { inboxTierOf } from "../../src/inbox/inbox-tier";
import { makeInboxItems } from "../../src/inbox/store/inbox-items";
import { OrganizationId, PersonId } from "../../src/schema/ids";
import type { LedgerDb } from "../../src/store/ledger-db";

const empty = new TextEncoder().encode(JSON.stringify({ title: "sealed" }));
const Sealed = Layer.succeed(
  Cipher,
  Cipher.of({
    open: () => Effect.succeed(empty),
    openAll: (values) => Effect.succeed(values.map(() => Either.right(empty))),
    seal: () => Effect.dieMessage("read only"),
  })
);

const [org = "", out = "/tmp/inbox-order.json"] = process.argv.slice(2);
const client = new Client({
  connectionString: process.env.LEDGER_DATABASE_URL,
});
await client.connect();
await client.query("begin read only");
await client.query("set local statement_timeout = '120s'");
const db = drizzle(client) as unknown as LedgerDb;

const { rows } = await client.query<{ person: string }>(
  `select distinct i.person_id as person
     from ledger.asks a
     join ledger.identities i on i.org_id = a.org_id and i.actor = a.addressee
      and i.until_seq is null and i.applied
    where a.org_id = $1 and a.until_seq is null
      and a.last_asked_at > now() - interval '30 days'`,
  [org]
);

const inbox = makeInboxItems(db, 500);
const now = Date.now();
const people: Record<string, unknown[]> = {};
const started = performance.now();
for (const [index, { person }] of rows.entries()) {
  const viewer = {
    orgId: OrganizationId.make(org),
    principal: "bench",
    person: PersonId.make(person),
  };
  const { items } = await Effect.runPromise(
    inbox
      .inWindow(viewer, {
        orgId: org,
        viewer: null,
        asOfSeq: Number.MAX_SAFE_INTEGER,
      })
      .pipe(Effect.provide(Sealed))
  );
  people[`person${index + 1}`] = items
    .filter(({ stage }) => stage === "needsYou")
    .map((item) => ({
      ask: item.ask,
      tier: inboxTierOf(item, now - DateTime.toEpochMillis(item.lastAskedAt)),
      reason: item.reason,
      action: item.action,
      shownAs: item.shownAs,
      ageHours: Math.round(
        (now - DateTime.toEpochMillis(item.lastAskedAt)) / 3_600_000
      ),
    }));
}
await client.query("rollback");
await client.end();
writeFileSync(out, JSON.stringify(people, null, 1));
console.log(
  JSON.stringify({
    people: rows.length,
    needsYou: Object.values(people).reduce(
      (sum, items) => sum + items.length,
      0
    ),
    ms: Math.round(performance.now() - started),
  })
);
