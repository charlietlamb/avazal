import { AiStoreLive } from "@avazal/ai/ai-store";
import { ComposeStoreLive } from "@avazal/ai/compose-store";
import { DraftStoreLive } from "@avazal/ai/draft-store";
import { LabelStoreLive } from "@avazal/ai/label-store";
import { AuthConfigLive } from "@avazal/auth/config";
import { SecretBoxLive } from "@avazal/auth/secret-box";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { DeliveryFailuresLive } from "@avazal/deliverability/delivery-failures";
import { DeliveryReportsLive } from "@avazal/deliverability/delivery-reports";
import { RecipientSuppressionsLive } from "@avazal/deliverability/recipient-suppressions";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { OutboxRepositoryLive } from "@avazal/mail/outbox-repository";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer } from "effect";
import { TEST_OWNER } from "../src/dev/seed/people";
import { SCENARIO_NAMES, seedScenario } from "../src/dev/seed/scenarios";
import { seedOrgWith } from "../src/dev/seed/test-org";

const DeliverabilityLive = DeliveryReportsLive.pipe(
  Layer.provide(
    Layer.mergeAll(
      DeliveryFailuresLive,
      RecipientSuppressionsLive,
      OutboxRepositoryLive
    )
  )
);

const SeedLive = Layer.mergeAll(
  DeliverabilityLive,
  MailAccountsLive,
  AiStoreLive,
  ComposeStoreLive,
  LabelStoreLive,
  DraftStoreLive,
  SecretBoxLive.pipe(Layer.provide(AuthConfigLive))
).pipe(
  Layer.provideMerge(MailStoreLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

const scenario = process.argv[2] ?? "canonical";
const cases = seedScenario(scenario);
if (cases === undefined) {
  throw new Error(
    `Unknown seed scenario ${scenario}. Pick one of ${SCENARIO_NAMES.join(", ")}.`
  );
}

BunRuntime.runMain(
  seedOrgWith(cases).pipe(
    Effect.tap((owner) =>
      Console.log(
        `seeded ${scenario} for ${TEST_OWNER.email} in organization ${owner.organizationId}`
      )
    ),
    Effect.provide(SeedLive)
  )
);
