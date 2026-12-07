import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { AgentId, type Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Array as Arr, Effect } from "effect";
import { Triggers } from "../src/services/triggers";
import {
  connect,
  draftFor,
  makeTriggersTestLive,
  tagOf,
  tenancy,
} from "./support/triggers-harness";

const LIMIT = 3;

const zoneOf = (member: Member, timeZone: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.update(user).set({ timeZone }).where(eq(user.id, member.userId))
    )
  );

const asAgent = (owner: Member): Member => ({
  ...owner,
  agent: {
    agentId: AgentId.make("agent_hostile"),
    credential: "api_key",
    name: "Claude",
    scopes: ["automations:write"],
  },
});

it.live(makeTriggersTestLive([["TRIGGERS_PER_ORG", String(LIMIT)]]))(
  "hostile triggers",
  (it) => {
    it.effect("racing creates never go past the per-org limit", () =>
      Effect.gen(function* () {
        const { admin } = yield* tenancy("trg-race");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const results = yield* Effect.all(
          Arr.makeBy(12, () =>
            Effect.either(triggers.create(admin, draftFor(key.id, "team")))
          ),
          { concurrency: "unbounded" }
        );
        expect(
          results.filter((result) => result._tag === "Right")
        ).toHaveLength(LIMIT);
        expect(yield* triggers.list(admin)).toHaveLength(LIMIT);
      })
    );

    it.effect("an agent cannot turn a trigger on, only a person can", () =>
      Effect.gen(function* () {
        const { admin } = yield* tenancy("trg-agent-on");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const created = yield* triggers.create(
          asAgent(admin),
          draftFor(key.id, "team")
        );
        expect(created.enabled).toBe(false);
        expect(
          yield* tagOf(triggers.toggle(asAgent(admin), created.id, true))
        ).toBe("Forbidden");
        expect((yield* triggers.get(admin, created.id)).enabled).toBe(false);
        expect((yield* triggers.toggle(admin, created.id, true)).enabled).toBe(
          true
        );
        expect(
          (yield* triggers.toggle(asAgent(admin), created.id, false)).enabled
        ).toBe(false);
      })
    );

    it.effect(
      "a member or another org cannot turn on or repoint a team trigger",
      () =>
        Effect.gen(function* () {
          const { admin, member, outsider } = yield* tenancy("trg-repoint");
          const triggers = yield* Triggers;
          const key = yield* connect(admin, true);
          const theirs = yield* connect(outsider, true);
          const team = yield* triggers.create(admin, draftFor(key.id, "team"));
          const pick = (connectionId: typeof key.id) => ({
            _tag: "Connected" as const,
            connectionId,
            targetId: "demo",
          });
          expect(yield* tagOf(triggers.toggle(member, team.id, true))).toBe(
            "Forbidden"
          );
          expect(
            yield* tagOf(triggers.reconnect(member, team.id, pick(key.id)))
          ).toBe("Forbidden");
          expect(yield* tagOf(triggers.toggle(outsider, team.id, true))).toBe(
            "TriggerNotFound"
          );
          expect(
            yield* tagOf(triggers.reconnect(outsider, team.id, pick(theirs.id)))
          ).toBe("TriggerNotFound");
          expect(yield* triggers.get(admin, team.id)).toEqual(team);
        })
    );

    it.effect("an owner with an unknown time zone cannot save a trigger", () =>
      Effect.gen(function* () {
        const { admin } = yield* tenancy("trg-zone");
        const triggers = yield* Triggers;
        const key = yield* connect(admin, true);
        const created = yield* triggers.create(admin, draftFor(key.id, "team"));
        yield* zoneOf(admin, "Mars/Base");
        expect(
          yield* tagOf(triggers.create(admin, draftFor(key.id, "team")))
        ).toBe("UnknownTimeZone");
        expect(
          yield* tagOf(
            triggers.update(admin, created.id, draftFor(key.id, "team"))
          )
        ).toBe("UnknownTimeZone");
        expect(yield* tagOf(triggers.toggle(admin, created.id, true))).toBe(
          "UnknownTimeZone"
        );
        yield* zoneOf(admin, "europe/london");
        expect(
          (yield* triggers.update(admin, created.id, draftFor(key.id, "team")))
            .id
        ).toBe(created.id);
      })
    );
  }
);
