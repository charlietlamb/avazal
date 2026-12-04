import { expect } from "bun:test";
import { readFileSync } from "node:fs";
import { Database } from "@avazal/db/client";
import { migrationsFolder } from "@avazal/db/migrations";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { sql, TransactionRollbackError } from "drizzle-orm";
import { Effect } from "effect";

const statements = readFileSync(
  `${migrationsFolder}/0128_concept_scopes.sql`,
  "utf8"
).split("--> statement-breakpoint");

const NOW = "2026-12-01T00:00:00Z";

const keyRow = (id: string, permissions: object | null) => sql`
  INSERT INTO "apikey" ("id", "key", "reference_id", "created_at", "updated_at", "permissions")
  VALUES (${id}, ${`hash-${id}`}, 'usr_scopes', ${NOW}, ${NOW}, ${permissions === null ? null : JSON.stringify(permissions)})`;

const identityRow = (id: string, permissions: readonly string[]) => sql`
  INSERT INTO "agent_identities" ("id", "organization_id", "owner_user_id", "name", "handle", "picture", "permissions", "reach", "audience", "created_at", "updated_at")
  VALUES (${id}, 'org_scopes', 'usr_scopes', ${id}, ${id}, ${id}, ${JSON.stringify(permissions)}::jsonb, '{}'::jsonb, 'owner', ${NOW}, ${NOW})`;

const runRow = (id: string, preapproved: unknown) => sql`
  INSERT INTO "agent_runs" ("id", "organization_id", "requester_user_id", "access", "harness", "title", "state", "source", "bound", "preapproved", "created_at", "updated_at")
  VALUES (${id}, 'org_scopes', 'usr_scopes', 'credits', 'fake', '\\x00'::bytea, 'queued', '\\x00'::bytea, false, ${preapproved === null ? null : JSON.stringify(preapproved)}::jsonb, ${NOW}, ${NOW})`;

const keys = {
  key_chat: { chat: ["read", "write"], search: ["read"] },
  key_mail: {
    mail: ["read", "write", "send"],
    calendar: ["read"],
    linear: ["write"],
    documents: ["read"],
  },
  key_overlap: { chat: ["read"], mail: ["read"], contacts: ["read"] },
  key_unmapped: { mail: ["archive"], search: ["read"], documents: ["write"] },
  key_current: { messages: ["read"], search: ["read"] },
};

const identities = {
  agid_old: ["contacts:read", "linear:read", "chat:read"],
  agid_overlap: ["chat:read", "mail:read", "search:read", "documents:write"],
  agid_unmapped: ["mail:archive", "search:read"],
  agid_new: ["messages:read"],
};

const runs = {
  run_only: ["messages_send"],
  run_mixed: ["asks_update", "messages_send", "runs_create"],
  run_other: ["asks_update"],
  run_scalar: "messages_send",
  run_nested: [["messages_send"]],
  run_none: null,
};

interface Outcome {
  readonly identities: Record<string, readonly string[]>;
  readonly keys: Record<string, unknown>;
  readonly runs: Record<string, unknown>;
}

const migrated = Effect.gen(function* () {
  const db = yield* Database;
  return yield* Effect.promise(async () => {
    let outcome: Outcome | undefined;
    await db
      .transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL session_replication_role = replica`);
        await tx.execute(keyRow("key_none", null));
        for (const [id, permissions] of Object.entries(keys)) {
          await tx.execute(keyRow(id, permissions));
        }
        for (const [id, permissions] of Object.entries(identities)) {
          await tx.execute(identityRow(id, permissions));
        }
        for (const [id, preapproved] of Object.entries(runs)) {
          await tx.execute(runRow(id, preapproved));
        }
        for (const statement of statements) {
          await tx.execute(sql.raw(statement));
        }
        const keyRows = await tx.execute<{
          id: string;
          permissions: string | null;
        }>(sql`SELECT "id", "permissions" FROM "apikey" ORDER BY "id"`);
        const identityRows = await tx.execute<{
          id: string;
          permissions: string[];
        }>(
          sql`SELECT "id", "permissions" FROM "agent_identities" ORDER BY "id"`
        );
        const runRows = await tx.execute<{ id: string; preapproved: unknown }>(
          sql`SELECT "id", "preapproved" FROM "agent_runs" ORDER BY "id"`
        );
        outcome = {
          keys: Object.fromEntries(
            keyRows.rows.map(({ id, permissions }) => [
              id,
              permissions === null ? null : JSON.parse(permissions),
            ])
          ),
          identities: Object.fromEntries(
            identityRows.rows.map(({ id, permissions }) => [id, permissions])
          ),
          runs: Object.fromEntries(
            runRows.rows.map(({ id, preapproved }) => [id, preapproved])
          ),
        };
        tx.rollback();
      })
      .catch((error) => {
        if (!(error instanceof TransactionRollbackError)) {
          throw error;
        }
      });
    return outcome as Outcome;
  });
});

it.layer(TestDatabase)("0128 concept scopes", (it) => {
  it.effect("rewrites api key permissions stored as JSON text", () =>
    Effect.gen(function* () {
      const { keys: stored } = yield* migrated;
      expect(stored.key_chat).toEqual({
        automations: ["read", "write"],
        messages: ["read", "send", "write"],
        people: ["read", "write"],
        search: ["read"],
        settings: ["read", "write"],
        tasks: ["read", "write"],
      });
      expect(stored.key_mail).toEqual({
        documents: ["read"],
        events: ["read"],
        messages: ["read", "send", "write"],
        settings: ["read", "write"],
        tasks: ["write"],
      });
    })
  );

  it.effect("keeps each new scope once when old scopes overlap", () =>
    Effect.gen(function* () {
      const { keys: stored } = yield* migrated;
      expect(stored.key_overlap).toEqual({
        automations: ["read"],
        messages: ["read"],
        people: ["read"],
        settings: ["read"],
        tasks: ["read"],
      });
    })
  );

  it.effect(
    "keeps scopes that have no mapping and keys without old scopes",
    () =>
      Effect.gen(function* () {
        const { keys: stored } = yield* migrated;
        expect(stored.key_unmapped).toEqual({
          documents: ["write"],
          mail: ["archive"],
          search: ["read"],
        });
        expect(stored.key_current).toEqual(keys.key_current);
        expect(stored.key_none).toBeNull();
      })
  );

  it.effect("rewrites agent identity permissions and dedupes them", () =>
    Effect.gen(function* () {
      const { identities: stored } = yield* migrated;
      expect(stored.agid_old).toEqual([
        "automations:read",
        "messages:read",
        "people:read",
        "settings:read",
        "tasks:read",
      ]);
      expect(stored.agid_overlap).toEqual([
        "automations:read",
        "documents:write",
        "messages:read",
        "people:read",
        "search:read",
        "settings:read",
        "tasks:read",
      ]);
      expect(stored.agid_unmapped).toEqual(["mail:archive", "search:read"]);
      expect(stored.agid_new).toEqual(["messages:read"]);
    })
  );

  it.effect(
    "renames messages_send in preapproved runs and keeps the rest",
    () =>
      Effect.gen(function* () {
        const { runs: stored } = yield* migrated;
        expect(stored).toEqual({
          run_only: ["messages_create"],
          run_mixed: ["asks_update", "messages_create", "runs_create"],
          run_other: ["asks_update"],
          run_scalar: "messages_send",
          run_nested: [["messages_send"]],
          run_none: null,
        });
      })
  );
});
