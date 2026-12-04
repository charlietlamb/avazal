import { expect } from "bun:test";
import { ConnectionsLive } from "@avazal/agents/repositories/connections";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import {
  type TriggerMatch,
  TriggerMatches,
} from "@avazal/ambient/services/trigger-matches";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { ambientLabel } from "@avazal/db/schema";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { UsageFeature } from "@avazal/schema/billing";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { WorkspaceFeature } from "@avazal/schema/workspace-features";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { AmbientClassifier } from "../../src/services/ambient/ambient-classifier";
import { AmbientAiLive } from "../../src/services/ambient/ambient-live";
import {
  addTrigger,
  jev,
  scriptJev,
  workspace,
} from "../ambient/ambient-harness";

const CHECKOUT = "checkout is failing for every EU customer since the deploy";

const featuresOff = new Map<string, ReadonlySet<WorkspaceFeature>>();
const tracked: {
  readonly organizationId: string;
  readonly feature: UsageFeature;
}[] = [];
const matched: TriggerMatch[] = [];

const FeatureBilling = Layer.succeed(
  Billing,
  Billing.of({
    ...billingOff("tests"),
    entitled: ({ id }, entitlement) =>
      Effect.sync(
        () =>
          !(
            (entitlement === "assistant" || entitlement === "triggers") &&
            featuresOff.get(id)?.has(entitlement) === true
          )
      ),
    track: ({ id }, feature) =>
      Effect.sync(() => {
        tracked.push({ organizationId: id, feature });
      }),
  })
);

const RecordedMatches = Layer.succeed(
  TriggerMatches,
  TriggerMatches.of({
    onMatch: (input) =>
      Effect.sync(() => {
        matched.push(input);
      }),
  })
);

const FeatureOffHarness = AmbientAiLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      ChatStoreLive,
      ChatAccountsLive,
      TriggerStoreLive,
      ConnectionsLive.pipe(
        Layer.provide(HarnessesLive),
        Layer.provide(FetchHttpClient.layer)
      ),
      FeatureBilling,
      RecordedMatches,
      jev.layer
    )
  ),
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

const classify = (
  organizationId: string,
  conversationId: ConversationId,
  messageId: ExternalId
) =>
  Effect.flatMap(AmbientClassifier, (classifier) =>
    classifier.classifyAttempt(
      { _tag: "ClassifyChat", organizationId, conversationId, messageId },
      1
    )
  );

const storedLabels = (conversationId: ConversationId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select()
        .from(ambientLabel)
        .where(eq(ambientLabel.conversationId, conversationId))
    )
  );

const SCENARIOS: readonly {
  readonly name: string;
  readonly off: readonly WorkspaceFeature[];
  readonly matches: boolean;
}[] = [
  { name: "both on", off: [], matches: true },
  { name: "triggers only", off: ["assistant"], matches: true },
  { name: "assistant only", off: ["triggers"], matches: false },
  { name: "neither", off: ["assistant", "triggers"], matches: false },
];

it.live(FeatureOffHarness, 60_000)("classification with features off", (it) => {
  for (const scenario of SCENARIOS) {
    it.effect(
      `FF-03: ${scenario.name} still labels the message and bills one classification`,
      () =>
        Effect.gen(function* () {
          jev.reset();
          matched.length = 0;
          tracked.length = 0;
          scriptJev({
            [CHECKOUT]: {
              message_type: { bug: 0.92, question: 0.05, request: 0.03 },
              is_incident: 0.8,
              asks_action: 0.4,
              about_1: 0.95,
            },
          });
          const { admin, conversationId, post } = yield* workspace(
            `ff03-${scenario.name.replaceAll(" ", "-")}`
          );
          featuresOff.set(admin.organizationId, new Set(scenario.off));
          yield* addTrigger(admin, [
            { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
            { fieldId: "where", op: { _tag: "Is", values: [conversationId] } },
          ]);
          const bug = yield* post("1.000100", CHECKOUT);

          expect(
            yield* classify(admin.organizationId, conversationId, bug)
          ).toBe("labelled");

          const [label] = yield* storedLabels(conversationId);
          expect([label?.type, label?.source]).toEqual(["bug", "jev"]);
          expect(tracked).toEqual([
            {
              organizationId: admin.organizationId,
              feature: "classifications",
            },
          ]);
          expect(matched.map(({ messageId }) => messageId)).toEqual(
            scenario.matches ? [bug] : []
          );
        })
    );
  }
});
