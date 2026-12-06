import { expect } from "bun:test";
import { AgentId, type Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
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
  }
);
