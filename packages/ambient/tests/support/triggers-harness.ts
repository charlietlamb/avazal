import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import {
  type TriggerDraft,
  type TriggerScope,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { RunWakeLive } from "@avazal/triggers/runs/run-wake";
import { ANY } from "@avazal/triggers/schema/selection";
import { FetchHttpClient } from "@effect/platform";
import { ConfigProvider, Effect, Layer } from "effect";
import { TriggerStoreLive } from "../../src/repositories/trigger-store";
import { TriggersLive } from "../../src/services/triggers";
import { RecordedDescribeLive } from "./recorded-describer";
import { StoredNoticesLive } from "./stored-notices";

export const makeTriggersTestLive = (
  settings: readonly (readonly [string, string])[] = []
) =>
  TriggersLive.pipe(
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
          new Map([["AGENTS_SCRIPTED_HARNESS", "true"], ...settings])
        ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
      )
    )
  );

export const tenancy = (slug: string) =>
  Effect.gen(function* () {
    const admin = yield* seedOrganization(`${slug}-a`);
    const member = yield* seedMember(admin.organizationId, `${slug}-b`);
    const outsider = yield* seedOrganization(`${slug}-c`);
    return { admin, member, outsider };
  });

export const connect = (member: Member, shared: boolean) =>
  Effect.flatMap(Connections, (keys) =>
    keys.connect(member, {
      _tag: "PasteKey",
      key: "fake_secret_value_123",
      shared,
    })
  );

export const draftFor = (
  connectionId: AgentConnectionId,
  scope: TriggerScope
): TriggerDraft => ({
  name: "Support bugs",
  scope,
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [
      { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
      { fieldId: "where", op: { _tag: "Is", values: ["C_support"] } },
    ],
  }),
  agent: { _tag: "Connected", connectionId, targetId: "demo" },
  prompt: "Find the cause and open a draft PR.",
});

export const tagOf = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) => Effect.map(Effect.flip(effect), (error) => error._tag);
