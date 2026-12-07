import { expect } from "bun:test";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { Database } from "@avazal/db/client";
import { member, memberDeparture, session } from "@avazal/db/schema";
import {
  type TriggerDraft,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { it } from "@avazal/testing/effect-test";
import { ANY } from "@avazal/triggers/schema/selection";
import { FetchHttpClient } from "@effect/platform";
import { and, eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Option, Schema } from "effect";
import { apiWithoutWorker } from "../api-client";
import { openWorkspace } from "../worker/worker-harness";
import { bearerCall, memberWithKey } from "./api-support";

const ScriptedKeysLive = ConnectionsLive.pipe(
  Layer.provide(
    HarnessesLive.pipe(
      Layer.provide(
        Layer.setConfigProvider(
          ConfigProvider.fromJson({ AGENTS_SCRIPTED_HARNESS: true })
        )
      )
    )
  ),
  Layer.provide(FetchHttpClient.layer)
);

const decodeIds = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ id: Schema.String }))
);

const joinAs = (organizationId: string, userId: string, memberId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    yield* Effect.promise(() =>
      db.insert(member).values({
        id: memberId,
        organizationId,
        userId,
        role: "member",
        createdAt: new Date(),
      })
    );
    yield* Effect.promise(() =>
      db
        .update(session)
        .set({ activeOrganizationId: organizationId })
        .where(eq(session.userId, userId))
    );
  });

const removeFrom = (organizationId: string, userId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    yield* Effect.promise(() =>
      db
        .delete(member)
        .where(
          and(
            eq(member.userId, userId),
            eq(member.organizationId, organizationId)
          )
        )
    );
    yield* Effect.promise(() =>
      db.insert(memberDeparture).values({
        organizationId,
        userId,
        departedAt: new Date(),
      })
    );
  });

const userOf = (email: string) =>
  Effect.flatMap(openWorkspace(email), (found) =>
    Option.match(found, {
      onNone: () => Effect.dieMessage(`no workspace for ${email}`),
      onSome: Effect.succeed,
    })
  );

const teamTrigger = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* memberWithKey(slug);
    const admin = yield* userOf(`${slug}@fuzz.test`);
    const connected = yield* Effect.flatMap(Connections, (keys) =>
      keys.connect(admin, {
        _tag: "PasteKey",
        key: "fake_secret_value_123",
        shared: true,
      })
    ).pipe(Effect.orDie, Effect.provide(ScriptedKeysLive));
    const draft: TriggerDraft = {
      name: "Team bugs",
      scope: "team",
      when: whenOf({
        _tag: "Message",
        events: ANY,
        conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
      }),
      agent: {
        _tag: "Connected",
        connectionId: connected.id,
        targetId: "demo",
      },
      prompt: "Find the cause.",
    };
    const created = yield* Effect.flatMap(TriggerStore, (store) =>
      store.insert(admin, draft)
    );
    return { owner, admin, trigger: created };
  });

const KEY_BODY = JSON.stringify({
  name: "Joined agent",
  scopes: ["automations:read"],
});

const decodeSecret = Schema.decodeUnknownSync(
  Schema.Struct({ secret: Schema.String })
);

it.live(apiWithoutWorker(), 120_000)("removed members", (it) => {
  it.effect(
    "a member removed from the org no longer sees or changes its team trigger, by session or by api key",
    () =>
      Effect.gen(function* () {
        const { owner, admin, trigger } = yield* teamTrigger("rm-owner");
        const guest = yield* memberWithKey("rm-guest");
        const guestUser = yield* userOf("rm-guest@fuzz.test");
        yield* joinAs(admin.organizationId, guestUser.userId, "mem_rm_guest");
        const created = yield* guest.call("/v1/agents/keys", {
          method: "POST",
          body: KEY_BODY,
        });
        const guestKey = yield* bearerCall(decodeSecret(created.body).secret);

        const listed = yield* guest.call("/v1/triggers");
        const keyed = yield* guestKey("/workspace/v1/triggers.list", {});
        expect(decodeIds(listed.body).map(({ id }) => id)).toEqual([
          trigger.id,
        ]);
        expect(decodeIds(keyed.body.items).map(({ id }) => id)).toEqual([
          trigger.id,
        ]);

        yield* removeFrom(admin.organizationId, guestUser.userId);

        const afterList = yield* guest.call("/v1/triggers");
        const afterEdit = yield* guest.call(`/v1/triggers/${trigger.id}`, {
          method: "DELETE",
        });
        const afterToggle = yield* guest.call(
          `/v1/triggers/${trigger.id}/enabled`,
          { method: "PUT", body: JSON.stringify({ enabled: false }) }
        );
        const keyList = yield* guestKey("/workspace/v1/triggers.list", {});
        const keyGet = yield* guestKey("/workspace/v1/triggers.get", {
          triggerId: trigger.id,
        });
        const keyRemove = yield* guestKey("/workspace/v1/triggers.remove", {
          triggerId: trigger.id,
        });

        expect(JSON.stringify([afterList.body, keyList.body])).not.toContain(
          trigger.id
        );
        expect(
          JSON.stringify([keyList.body, keyGet.body, keyRemove.body])
        ).not.toContain("Team bugs");
        expect([afterEdit.status, afterToggle.status]).toEqual([404, 404]);
        expect(afterEdit.body._tag).toBe("TriggerNotFound");
        expect(
          [keyGet.status, keyRemove.status].every((status) => status >= 400)
        ).toBe(true);

        const still = yield* owner.call("/v1/triggers");
        expect(decodeIds(still.body).map(({ id }) => id)).toEqual([trigger.id]);
        const stored = yield* Effect.flatMap(TriggerStore, (store) =>
          store.load(trigger.id)
        );
        expect(Option.map(stored, ({ trigger: kept }) => kept)).toEqual(
          Option.some(trigger)
        );
      }).pipe(Effect.scoped)
  );
});
