import { expect } from "bun:test";
import { readFileSync } from "node:fs";
import { scopesFromPermissions } from "@avazal/schema/agents/agent-scopes";
import { Database } from "@avazal/db/client";
import { migrationsFolder } from "@avazal/db/migrations";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

const statements = readFileSync(
  `${migrationsFolder}/0128_concept_scopes.sql`,
  "utf8"
).split("--> statement-breakpoint");

const NOW = "2026-12-01T00:00:00Z";

const keyRow = (id: string, permissions: string | null) => sql`
  INSERT INTO "apikey" ("id", "key", "reference_id", "created_at", "updated_at", "permissions")
  VALUES (${id}, ${`hash-${id}`}, 'usr_scopes', ${NOW}, ${NOW}, ${permissions})`;

const identityRow = (id: string, permissions: readonly string[]) => sql`
  INSERT INTO "agent_identities" ("id", "organization_id", "owner_user_id", "name", "handle", "picture", "permissions", "reach", "audience", "created_at", "updated_at")
  VALUES (${id}, 'org_scopes', 'usr_scopes', ${id}, ${id}, 'robot', ${JSON.stringify(permissions)}::jsonb, '{}'::jsonb, 'personal', ${NOW}, ${NOW})`;

const migrated = Effect.gen(function* () {
  const db = yield* Database;
  return yield* Effect.promise(() =>
    db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL session_replication_role = replica`);
      await tx.execute(
        keyRow(
          "key_chat",
          JSON.stringify({ chat: ["read", "write"], search: ["read"] })
        )
      );
      await tx.execute(
        keyRow(
          "key_mail",
          JSON.stringify({
            mail: ["read", "write", "send"],
            calendar: ["read"],
            linear: ["write"],
            documents: ["read"],
          })
        )
      );
      await tx.execute(keyRow("key_none", null));
      await tx.execute(
        identityRow("agid_old", ["contacts:read", "linear:read", "chat:read"])
      );
      await tx.execute(identityRow("agid_new", ["messages:read"]));
      for (const statement of statements) {
        await tx.execute(sql.raw(statement));
      }
      const keys = await tx.execute<{ id: string; permissions: string | null }>(
        sql`SELECT "id", "permissions" FROM "apikey" ORDER BY "id"`
      );
      const identities = await tx.execute<{ id: string; permissions: string[] }>(
        sql`SELECT "id", "permissions" FROM "agent_identities" ORDER BY "id"`
      );
      return { keys: keys.rows, identities: identities.rows };
    })
  );
});

const scopesOf = (permissions: string | null) =>
  [...scopesFromPermissions(permissions === null ? null : JSON.parse(permissions))].toSorted();

it.layer(TestDatabase)("0128 concept scopes", (it) => {
  it.effect("rewrites stored key and identity scopes to concept scopes", () =>
    Effect.gen(function* () {
      const { keys, identities } = yield* migrated;
      const key = (id: string) =>
        keys.find((row) => row.id === id)?.permissions ?? null;
      expect(scopesOf(key("key_chat"))).toEqual([
        "automations:read",
        "automations:write",
        "messages:read",
        "messages:send",
        "messages:write",
        "people:read",
        "people:write",
        "search:read",
        "settings:read",
        "settings:write",
        "tasks:read",
        "tasks:write",
      ]);
      expect(scopesOf(key("key_mail"))).toEqual([
        "documents:read",
        "events:read",
        "messages:read",
        "messages:send",
        "messages:write",
        "settings:read",
        "settings:write",
        "tasks:write",
      ]);
      expect(key("key_none")).toBeNull();
      expect(identities).toEqual([
        {
          id: "agid_new",
          permissions: ["messages:read"],
        },
        {
          id: "agid_old",
          permissions: [
            "automations:read",
            "messages:read",
            "people:read",
            "settings:read",
            "tasks:read",
          ],
        },
      ]);
    })
  );
});
