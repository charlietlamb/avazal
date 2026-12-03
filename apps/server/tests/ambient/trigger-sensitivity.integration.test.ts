import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { trigger } from "@avazal/db/schema";
import {
  PAST_MATCH_LEVELS_PATH,
  TRIGGERS_PATH,
} from "@avazal/schema/ambient/triggers/api";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Option, Schema } from "effect";
import { apiWithoutWorker } from "../api-client";
import { memberWithKey, scriptedKey } from "../fuzz/api-support";
import { openWorkspace } from "../worker/worker-harness";

const ScriptedApi = apiWithoutWorker().pipe(
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromJson({ AGENTS_SCRIPTED_HARNESS: true }).pipe(
        ConfigProvider.orElse(ConfigProvider.fromEnv)
      )
    )
  )
);

const Saved = Schema.Struct({ id: TriggerId, sensitivity: Schema.String });

const BUGS = [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }];

const draft = (connectionId: string, sensitivity?: string) => ({
  name: "Support bugs",
  scope: "personal",
  when: { sources: [{ _tag: "Message", conditions: BUGS }] },
  agent: { _tag: "Connected", connectionId, targetId: "demo" },
  prompt: "Find the cause.",
  ...(sensitivity === undefined ? {} : { sensitivity }),
});

const stored = (id: TriggerId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ sensitivity: trigger.sensitivity })
        .from(trigger)
        .where(eq(trigger.id, id))
    )
  ).pipe(Effect.map((rows) => rows[0]?.sensitivity));

it.live(ScriptedApi, 120_000)("trigger sensitivity over the api", (it) => {
  it.effect(
    "a trigger saves standard by default, keeps its level across edits that omit it, and rejects unknown levels",
    () =>
      Effect.gen(function* () {
        const { call } = yield* memberWithKey("sensitivity-api");
        const owner = yield* Effect.flatMap(
          openWorkspace("sensitivity-api@fuzz.test"),
          Option.match({
            onNone: () => Effect.dieMessage("no workspace"),
            onSome: Effect.succeed,
          })
        );
        const key = yield* scriptedKey(owner);
        const send = (path: string, method: string, body: unknown) =>
          call(path, { method, body: JSON.stringify(body) });
        const saved = (body: unknown) => Schema.decodeUnknownSync(Saved)(body);

        const created = yield* send(TRIGGERS_PATH, "POST", draft(key.id));
        expect(created.status).toBe(201);
        const { id, sensitivity } = saved(created.body);
        expect(sensitivity).toBe("standard");
        expect(yield* stored(id)).toBe("standard");

        const strict = yield* send(
          `${TRIGGERS_PATH}/${id}`,
          "PUT",
          draft(key.id, "strict")
        );
        expect([strict.status, saved(strict.body).sensitivity]).toEqual([
          200,
          "strict",
        ]);

        const edited = yield* send(`${TRIGGERS_PATH}/${id}`, "PUT", {
          ...draft(key.id),
          name: "Renamed",
        });
        expect([edited.status, saved(edited.body).sensitivity]).toEqual([
          200,
          "strict",
        ]);

        const listed = yield* call(TRIGGERS_PATH);
        expect(listed.body).toEqual([
          expect.objectContaining({ id, sensitivity: "strict" }),
        ]);

        const loose = yield* send(
          TRIGGERS_PATH,
          "POST",
          draft(key.id, "loose")
        );
        expect(loose.status).toBe(400);

        const levels = yield* send(PAST_MATCH_LEVELS_PATH, "POST", {
          triggerId: id,
          when: BUGS,
        });
        expect([levels.status, levels.body]).toEqual([
          200,
          { strict: 0, standard: 0, relaxed: 0, unscored: 0 },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a trigger keeps the owner's words and references over the api, and a body without references saves as before",
    () =>
      Effect.gen(function* () {
        const { call } = yield* memberWithKey("refs-api");
        const owner = yield* Effect.flatMap(
          openWorkspace("refs-api@fuzz.test"),
          Option.match({
            onNone: () => Effect.dieMessage("no workspace"),
            onSome: Effect.succeed,
          })
        );
        const key = yield* scriptedKey(owner);
        const send = (path: string, method: string, body: unknown) =>
          call(path, { method, body: JSON.stringify(body) });
        const prompt = "#bugs and @dms, anything urgent";
        const refs = [
          { kind: "channel", id: "@dms", label: "@dms", start: 10, end: 14 },
        ];

        const created = yield* send(TRIGGERS_PATH, "POST", {
          ...draft(key.id),
          when: {
            sources: [{ _tag: "Message", conditions: [] }],
            fitsPrompt: true,
          },
          prompt,
          refs,
        });
        expect(created.status).toBe(201);
        expect(created.body).toMatchObject({ prompt, refs });

        const misplaced = yield* send(TRIGGERS_PATH, "POST", {
          ...draft(key.id),
          prompt,
          refs: [{ ...refs[0], start: 0, end: 4 }],
        });
        expect(misplaced.status).toBe(400);

        const plain = yield* send(TRIGGERS_PATH, "POST", draft(key.id));
        expect(plain.status).toBe(201);
        expect(plain.body).not.toHaveProperty("refs");
        expect(
          (yield* call(TRIGGERS_PATH)).body as readonly unknown[]
        ).toHaveLength(2);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the migration defaults rows written without a level to standard and refuses unknown levels",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const columns = yield* Effect.promise(() =>
          db.execute<{
            table_name: string;
            column_name: string;
            is_nullable: string;
            column_default: string | null;
          }>(sql`
            select table_name, column_name, is_nullable, column_default
            from information_schema.columns
            where (table_name = 'triggers' and column_name = 'sensitivity')
               or (table_name = 'trigger_matches'
                   and column_name in ('sensitivity', 'type_p', 'about_p'))
            order by table_name, column_name
          `)
        );
        expect(
          columns.rows.map((row) => [
            row.table_name,
            row.column_name,
            row.is_nullable,
            row.column_default,
          ])
        ).toEqual([
          ["trigger_matches", "about_p", "YES", null],
          ["trigger_matches", "sensitivity", "YES", null],
          ["trigger_matches", "type_p", "YES", null],
          ["triggers", "sensitivity", "NO", "'standard'::text"],
        ]);

        const { call } = yield* memberWithKey("sensitivity-db");
        const owner = yield* Effect.flatMap(
          openWorkspace("sensitivity-db@fuzz.test"),
          Option.match({
            onNone: () => Effect.dieMessage("no workspace"),
            onSome: Effect.succeed,
          })
        );
        const key = yield* scriptedKey(owner);
        const created = yield* call(TRIGGERS_PATH, {
          method: "POST",
          body: JSON.stringify(draft(key.id, "relaxed")),
        });
        const { id } = Schema.decodeUnknownSync(Saved)(created.body);
        const refused = yield* Effect.exit(
          Effect.tryPromise(() =>
            db
              .update(trigger)
              .set({ sensitivity: "loose" })
              .where(eq(trigger.id, id))
          )
        );
        expect(refused._tag).toBe("Failure");
        expect(yield* stored(id)).toBe("relaxed");
      }).pipe(Effect.scoped)
  );
});
