import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

const CHAT_TABLES = [
  "chat_accounts",
  "chat_activity_done",
  "chat_bot_grants",
  "chat_conversation_members",
  "chat_conversations",
  "chat_deliveries",
  "chat_drafts",
  "chat_emoji",
  "chat_events",
  "chat_files",
  "chat_later",
  "chat_members",
  "chat_memberships",
  "chat_mentions",
  "chat_message_files",
  "chat_messages",
  "chat_operations",
  "chat_orgs",
  "chat_presence",
  "chat_rate_budgets",
  "chat_reaction_removals",
  "chat_reactions",
  "chat_scheduled_metadata",
  "chat_sidebar_imports",
  "chat_sidebar_section_items",
  "chat_sidebar_sections",
  "chat_task_rows",
  "chat_task_views",
  "chat_thread_states",
  "chat_tracking",
  "chat_usergroups",
  "chat_workspaces",
];

const SEALED = `'\\x01'`;

const tenantRows: Record<string, (org: string, user: string) => string> = {
  chat_accounts: (org, user) =>
    `INSERT INTO chat_accounts (id, organization_id, workspace_id, user_id, member_external_id, status, created_at, updated_at) VALUES ('chac_x', '${org}', 'chws_a', '${user}', 'U2', 'active', now(), now())`,
  chat_orgs: (org) =>
    `INSERT INTO chat_orgs (workspace_id, external_id, organization_id, name, synced_at) VALUES ('chws_a', 'E2', '${org}', 'Northwind', now())`,
  chat_members: (org) =>
    `INSERT INTO chat_members (workspace_id, external_id, organization_id, kind, name, fields, synced_at) VALUES ('chws_a', 'U9', '${org}', 'person', ${SEALED}, ${SEALED}, now())`,
  chat_usergroups: (org) =>
    `INSERT INTO chat_usergroups (workspace_id, external_id, organization_id, handle, name, synced_at) VALUES ('chws_a', 'S1', '${org}', 'eng', 'Eng', now())`,
  chat_presence: (org) =>
    `INSERT INTO chat_presence (workspace_id, member_external_id, organization_id) VALUES ('chws_a', 'U9', '${org}')`,
  chat_conversations: (org) =>
    `INSERT INTO chat_conversations (id, organization_id, workspace_id, external_id, kind, properties, synced_at) VALUES ('chcv_x', '${org}', 'chws_a', 'C9', 'channel', ${SEALED}, now())`,
  chat_conversation_members: (org) =>
    `INSERT INTO chat_conversation_members (conversation_id, member_external_id, organization_id, workspace_id) VALUES ('chcv_a', 'U9', '${org}', 'chws_a')`,
  chat_memberships: (org) =>
    `INSERT INTO chat_memberships (account_id, conversation_id, organization_id) VALUES ('chac_a', 'chcv_a', '${org}')`,
  chat_thread_states: (org) =>
    `INSERT INTO chat_thread_states (account_id, conversation_id, root_message_id, organization_id, source) VALUES ('chac_a', 'chcv_a', '1.1', '${org}', 'avazal')`,
  chat_tracking: (org) =>
    `INSERT INTO chat_tracking (organization_id, conversation_id, message_id, workspace_id, state, source, opened_at, updated_at) VALUES ('${org}', 'chcv_a', '1.1', 'chws_a', 'open', 'reaction', now(), now())`,
  chat_activity_done: (org) =>
    `INSERT INTO chat_activity_done (account_id, conversation_id, message_id, organization_id, done_at) VALUES ('chac_a', 'chcv_a', '1.1', '${org}', now())`,
  chat_scheduled_metadata: (org) =>
    `INSERT INTO chat_scheduled_metadata (account_id, scheduled_id, conversation_id, organization_id, send_at, request) VALUES ('chac_a', 'Q1', 'chcv_a', '${org}', now(), ${SEALED})`,
  chat_drafts: (org) =>
    `INSERT INTO chat_drafts (account_id, conversation_id, organization_id, content, updated_at) VALUES ('chac_a', 'chcv_a', '${org}', '{"blocks":[]}', now())`,
  chat_later: (org) =>
    `INSERT INTO chat_later (account_id, conversation_id, message_id, organization_id, state, saved_at, updated_at) VALUES ('chac_a', 'chcv_a', '1.1', '${org}', 'in_progress', now(), now())`,
  chat_messages: (org) =>
    `INSERT INTO chat_messages (conversation_id, external_id, organization_id, workspace_id, sent_at, kind, content, attachments, synced_at) VALUES ('chcv_a', '9.9', '${org}', 'chws_a', now(), 'message', ${SEALED}, ${SEALED}, now())`,
  chat_reactions: (org) =>
    `INSERT INTO chat_reactions (conversation_id, message_id, emoji, member_external_id, organization_id, workspace_id, created_at) VALUES ('chcv_a', '1.1', 'tada', 'U1', '${org}', 'chws_a', now())`,
  chat_reaction_removals: (org) =>
    `INSERT INTO chat_reaction_removals (conversation_id, message_id, emoji, member_external_id, organization_id, removed_at) VALUES ('chcv_a', '1.1', 'tada', 'U1', '${org}', now())`,
  chat_mentions: (org) =>
    `INSERT INTO chat_mentions (conversation_id, message_id, target, organization_id, workspace_id, sent_at) VALUES ('chcv_a', '1.1', 'here', '${org}', 'chws_a', now())`,
  chat_message_files: (org) =>
    `INSERT INTO chat_message_files (conversation_id, message_id, file_external_id, organization_id, workspace_id, position) VALUES ('chcv_a', '1.1', 'F2', '${org}', 'chws_a', 1)`,
  chat_files: (org) =>
    `INSERT INTO chat_files (workspace_id, external_id, organization_id, name, mode) VALUES ('chws_a', 'F9', '${org}', 'a.pdf', 'hosted')`,
  chat_emoji: (org) =>
    `INSERT INTO chat_emoji (workspace_id, name, organization_id) VALUES ('chws_a', 'party', '${org}')`,
  chat_operations: (org) =>
    `INSERT INTO chat_operations (account_id, operation_id, organization_id, created_at, record) VALUES ('chac_a', 'op1', '${org}', now(), ${SEALED})`,
  chat_events: (org) =>
    `INSERT INTO chat_events (workspace_id, seq, organization_id, type, payload, created_at) VALUES ('chws_a', 99, '${org}', 'emoji.changed', '{"_tag":"emoji.changed"}', now())`,
};

const BASE_ROWS = (org: string, user: string) => [
  `INSERT INTO chat_workspaces (id, organization_id, provider, external_id, name, status, created_at, updated_at) VALUES ('chws_a', '${org}', 'slack', 'T1', 'Autumn', 'live', now(), now())`,
  `INSERT INTO chat_accounts (id, organization_id, workspace_id, user_id, member_external_id, status, created_at, updated_at) VALUES ('chac_a', '${org}', 'chws_a', '${user}', 'U1', 'active', now(), now())`,
  `INSERT INTO chat_conversations (id, organization_id, workspace_id, external_id, kind, properties, synced_at) VALUES ('chcv_a', '${org}', 'chws_a', 'C1', 'channel', ${SEALED}, now())`,
  `INSERT INTO chat_messages (conversation_id, external_id, organization_id, workspace_id, sent_at, kind, content, attachments, synced_at) VALUES ('chcv_a', '1.1', '${org}', 'chws_a', now(), 'message', ${SEALED}, ${SEALED}, now())`,
  `INSERT INTO chat_reactions (conversation_id, message_id, emoji, member_external_id, organization_id, workspace_id, created_at) VALUES ('chcv_a', '1.1', 'eyes', 'U1', '${org}', 'chws_a', now())`,
  `INSERT INTO chat_mentions (conversation_id, message_id, target, organization_id, workspace_id, sent_at) VALUES ('chcv_a', '1.1', 'U1', '${org}', 'chws_a', now())`,
  `INSERT INTO chat_message_files (conversation_id, message_id, file_external_id, organization_id, workspace_id, position) VALUES ('chcv_a', '1.1', 'F1', '${org}', 'chws_a', 0)`,
];

const outcome = (statement: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.tryPromise(() => db.execute(sql.raw(statement))).pipe(
      Effect.match({
        onFailure: (error) =>
          String((error.cause as { cause?: { code?: string } }).cause?.code),
        onSuccess: () => "inserted",
      })
    )
  );

const count = (table: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ n: number }>(
        sql.raw(`SELECT count(*)::int AS n FROM ${table}`)
      )
    )
  ).pipe(Effect.map((result) => result.rows[0]?.n ?? -1));

it.layer(TestDatabase)("chat tables", (it) => {
  it.effect("the migration creates every chat table", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const result = yield* Effect.promise(() =>
        db.execute<{ table_name: string }>(
          sql`SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'chat\\_%' ORDER BY table_name`
        )
      );
      expect(result.rows.map((row) => row.table_name)).toEqual(CHAT_TABLES);
    })
  );

  it.effect(
    "every tenant table refuses a row owned by another organization",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedOrganization("chatowner");
        const other = yield* seedOrganization("chatother");
        for (const statement of BASE_ROWS(owner.organizationId, owner.userId)) {
          expect(yield* outcome(statement)).toBe("inserted");
        }
        const refused = yield* Effect.forEach(
          Object.entries(tenantRows),
          ([table, row]) =>
            Effect.map(
              outcome(row(other.organizationId, other.userId)),
              (code) => [table, code] as const
            )
        );
        expect(refused).toEqual(
          Object.keys(tenantRows).map((table) => [table, "23503"] as const)
        );
        const accepted = yield* Effect.forEach(
          Object.entries(tenantRows),
          ([table, row]) =>
            Effect.map(
              outcome(row(owner.organizationId, other.userId)),
              (code) => [table, code] as const
            )
        );
        expect(accepted).toEqual(
          Object.keys(tenantRows).map((table) => [table, "inserted"] as const)
        );
      })
  );

  it.effect("closed sets reject values outside their schema literals", () =>
    Effect.gen(function* () {
      const owner = yield* seedOrganization("chatkinds");
      const org = owner.organizationId;
      expect(
        yield* outcome(
          `INSERT INTO chat_workspaces (id, organization_id, provider, external_id, name, status, created_at, updated_at) VALUES ('chws_k', '${org}', 'discord', 'T1', 'X', 'live', now(), now())`
        )
      ).toBe("23514");
      expect(
        yield* outcome(
          `INSERT INTO chat_workspaces (id, organization_id, provider, external_id, name, status, created_at, updated_at) VALUES ('chws_k', '${org}', 'slack', 'T1', 'X', 'live', now(), now())`
        )
      ).toBe("inserted");
      expect(
        yield* outcome(
          `INSERT INTO chat_conversations (id, organization_id, workspace_id, external_id, kind, properties, synced_at) VALUES ('chcv_k', '${org}', 'chws_k', 'C1', 'forum', ${SEALED}, now())`
        )
      ).toBe("23514");
      expect(
        yield* outcome(
          `INSERT INTO chat_members (workspace_id, external_id, organization_id, kind, name, fields, synced_at) VALUES ('chws_k', 'U1', '${org}', 'robot', ${SEALED}, ${SEALED}, now())`
        )
      ).toBe("23514");
      expect(
        yield* outcome(
          `INSERT INTO chat_later (account_id, conversation_id, message_id, organization_id, state, saved_at, updated_at) VALUES ('chac_a', 'chcv_a', '2.2', '${org}', 'snoozed', now(), now())`
        )
      ).toBe("23514");
    })
  );

  it.effect(
    "content columns are bytea with search-term columns beside them",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const columns = yield* Effect.promise(() =>
          db.execute<{ column: string; type: string }>(
            sql`SELECT table_name || '.' || column_name AS column, data_type AS type FROM information_schema.columns WHERE table_name IN ('chat_messages', 'chat_files', 'chat_members') AND column_name IN ('content', 'plain_text', 'search', 'search_terms', 'email', 'name') ORDER BY 1`
          )
        );
        const indexes = yield* Effect.promise(() =>
          db.execute<{ indexname: string }>(
            sql`SELECT indexname FROM pg_indexes WHERE indexname IN ('chat_messages_search_terms_idx', 'chat_files_search_terms_idx', 'chat_messages_search_idx') ORDER BY 1`
          )
        );
        expect({
          columns: columns.rows,
          indexes: indexes.rows.map((row) => row.indexname),
        }).toEqual({
          columns: [
            { column: "chat_files.name", type: "bytea" },
            { column: "chat_files.search_terms", type: "ARRAY" },
            { column: "chat_members.email", type: "bytea" },
            { column: "chat_members.name", type: "bytea" },
            { column: "chat_messages.content", type: "bytea" },
            { column: "chat_messages.search_terms", type: "ARRAY" },
          ],
          indexes: [
            "chat_files_search_terms_idx",
            "chat_messages_search_terms_idx",
          ],
        });
      })
  );

  it.effect("a top-level draft is unique per account and conversation", () =>
    Effect.gen(function* () {
      const draft = (root: string) =>
        `INSERT INTO chat_drafts (account_id, conversation_id, thread_root_id, organization_id, content, updated_at) SELECT 'chac_x', 'chcv_x', ${root}, organization_id, ${SEALED}, now() FROM chat_accounts WHERE id = 'chac_x'`;
      expect([
        yield* outcome(draft("NULL")),
        yield* outcome(draft("NULL")),
        yield* outcome(draft("'1.1'")),
        yield* outcome(draft("'1.1'")),
      ]).toEqual(["inserted", "23505", "inserted", "23505"]);
    })
  );

  it.effect("deleting a workspace leaves no chat rows behind", () =>
    Effect.gen(function* () {
      expect(yield* outcome("DELETE FROM chat_workspaces")).toBe("inserted");
      const counts = yield* Effect.forEach(
        CHAT_TABLES.filter(
          (table) =>
            table !== "chat_deliveries" && table !== "chat_rate_budgets"
        ),
        (table) => Effect.map(count(table), (n) => [table, n] as const)
      );
      expect(counts.filter(([, n]) => n > 0)).toEqual([]);
    })
  );
});
