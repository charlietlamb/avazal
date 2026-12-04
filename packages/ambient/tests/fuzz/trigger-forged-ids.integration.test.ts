import { describe, expect, test } from "bun:test";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunWakeLive } from "@avazal/agents/services/run-wake";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { trigger } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  pickOf,
  type Trigger,
  type TriggerDraft,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { forgedId } from "@avazal/testing/property/identity";
import { FetchHttpClient } from "@effect/platform";
import {
  ConfigProvider,
  Effect,
  Either,
  FastCheck,
  Layer,
  Schema,
} from "effect";
import { TriggerStoreLive } from "../../src/repositories/trigger-store";
import { Triggers, TriggersLive } from "../../src/services/triggers";
import { RecordedDescribeLive } from "../support/recorded-describer";
import { StoredNoticesLive } from "../support/stored-notices";

const TriggersFuzzLive = TriggersLive.pipe(
  Layer.provide(StoredNoticesLive),
  Layer.provide(RecordedDescribeLive),
  Layer.provideMerge(TriggerStoreLive),
  Layer.provideMerge(RunStoreLive.pipe(Layer.provideMerge(RunWakeLive))),
  Layer.provideMerge(ConnectionsLive),
  Layer.provide(HarnessesLive),
  Layer.provide(FetchHttpClient.layer),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([["AGENTS_SCRIPTED_HARNESS", "true"]])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

const SEED = 1729;
const FORGED_RUNS = 40;

const decodeId = Schema.decodeUnknownEither(TriggerId);

const draftFor = (connectionId: AgentConnectionId): TriggerDraft => ({
  name: "Support bugs",
  scope: "team",
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  }),
  agent: { _tag: "Connected", connectionId, targetId: "demo" },
  prompt: "Find the cause and open a draft PR.",
});

const arrange = (slug: string) =>
  Effect.gen(function* () {
    const admin = yield* seedOrganization(slug);
    const key = yield* Effect.flatMap(Connections, (keys) =>
      keys.connect(admin, {
        _tag: "PasteKey",
        key: "fake_secret_value_123",
        shared: true,
      })
    );
    const created = yield* Effect.flatMap(Triggers, (triggers) =>
      triggers.create(admin, draftFor(key.id))
    );
    return { admin, key: key.id, trigger: created };
  });

const stored = Effect.flatMap(Database, (db) =>
  Effect.promise(() => db.select().from(trigger))
);

const idsFrom = (real: Trigger): readonly TriggerId[] => {
  const forged = FastCheck.sample(forgedId("trg"), {
    numRuns: FORGED_RUNS,
    seed: SEED,
  });
  const variants = [
    `trg_${real.id.slice(4).toUpperCase()}`,
    `${real.id} `,
    ` ${real.id}`,
    real.id.slice(0, -1),
    `${real.id}%`,
    `${real.id}' OR '1'='1`,
    real.id.replace("trg_", "trg_%"),
    "trg_%",
    "trg_",
    `trg_${"é".repeat(300)}`,
  ];
  return [...forged, ...variants].flatMap((candidate) => {
    const decoded = decodeId(candidate);
    return Either.isRight(decoded) && decoded.right !== real.id
      ? [decoded.right]
      : [];
  });
};

interface Op {
  readonly call: (
    caller: Member,
    id: TriggerId,
    own: Trigger
  ) => Effect.Effect<unknown, { readonly _tag: string }, Triggers>;
  readonly name: string;
}

const OPS: readonly Op[] = [
  {
    name: "triggers_get",
    call: (caller, id) =>
      Effect.flatMap(Triggers, (triggers) => triggers.get(caller, id)),
  },
  {
    name: "triggers_update",
    call: (caller, id, own) =>
      Effect.flatMap(Triggers, (triggers) =>
        triggers.update(caller, id, { ...draftFor(keyOf(own)), name: "Taken" })
      ),
  },
  {
    name: "triggers_update_enabled",
    call: (caller, id) =>
      Effect.flatMap(Triggers, (triggers) =>
        triggers.toggle(caller, id, false)
      ),
  },
  {
    name: "triggers_reconnect",
    call: (caller, id, own) =>
      Effect.flatMap(Triggers, (triggers) =>
        triggers.reconnect(caller, id, {
          connectionId: keyOf(own),
          targetId: "demo",
        })
      ),
  },
  {
    name: "triggers_pause",
    call: (caller, id) =>
      Effect.flatMap(Triggers, (triggers) => triggers.pause(caller, id)),
  },
  {
    name: "triggers_delete",
    call: (caller, id) =>
      Effect.flatMap(Triggers, (triggers) => triggers.remove(caller, id)),
  },
];

const keyOf = (own: Trigger): AgentConnectionId => {
  const pick = pickOf(own.agent);
  if (pick === null) {
    throw new Error("trigger has no connected agent");
  }
  return pick.connectionId;
};

it.live(TriggersFuzzLive, 120_000)("trigger forged ids", (it) => {
  for (const op of OPS) {
    it.effect(
      `AK-17: ${op.name} with another org's id or a forged id is TriggerNotFound, never Forbidden, and changes nothing`,
      () =>
        Effect.gen(function* () {
          const mine = yield* arrange(`ak17-${op.name}-a`);
          const theirs = yield* arrange(`ak17-${op.name}-b`);
          const before = yield* stored;

          const attempts = [theirs.trigger.id, ...idsFrom(theirs.trigger)];
          const tags = yield* Effect.forEach(attempts, (id) =>
            Effect.map(
              Effect.either(op.call(mine.admin, id, mine.trigger)),
              (result) =>
                Either.match(result, {
                  onLeft: ({ _tag }) => _tag,
                  onRight: () => "Succeeded",
                })
            )
          );

          expect(attempts.length).toBeGreaterThan(FORGED_RUNS / 2);
          expect(new Set(tags)).toEqual(new Set(["TriggerNotFound"]));
          expect(yield* stored).toEqual(before);
          const listed = yield* Effect.flatMap(Triggers, (triggers) =>
            triggers.list(mine.admin)
          );
          expect(listed.map(({ id }) => id)).toEqual([mine.trigger.id]);
        })
    );
  }

  it.effect(
    "AK-17: each op does succeed on the caller's own trigger, so the not-found above is discriminating",
    () =>
      Effect.gen(function* () {
        const mine = yield* arrange("ak17-control");
        const triggers = yield* Triggers;
        expect((yield* triggers.get(mine.admin, mine.trigger.id)).id).toBe(
          mine.trigger.id
        );
        expect(
          (yield* triggers.update(mine.admin, mine.trigger.id, {
            ...draftFor(mine.key),
            name: "Renamed",
          })).name
        ).toBe("Renamed");
        expect(
          (yield* triggers.toggle(mine.admin, mine.trigger.id, false)).enabled
        ).toBe(false);
        yield* triggers.remove(mine.admin, mine.trigger.id);
        expect(yield* triggers.list(mine.admin)).toEqual([]);
      })
  );
});

const CONTROL_IDS = ["trg_\u0000", "trg_a\u0000b", "trg_\u001f", "trg_\u007f"];

describe("trigger NUL id", () => {
  test("AK-17: an id holding a NUL byte or other control character never decodes, so no op reaches the database with one", () => {
    expect(CONTROL_IDS.filter((id) => Either.isRight(decodeId(id)))).toEqual(
      []
    );
  });
});
