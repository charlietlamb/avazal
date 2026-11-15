import { AiStoreLive } from "@avazal/ai/repositories/ai-store";
import { ComposeStoreLive } from "@avazal/ai/repositories/compose/compose-store";
import { DraftStoreLive } from "@avazal/ai/repositories/drafts/draft-store";
import { LabelStoreLive } from "@avazal/ai/repositories/labels/label-store";
import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer } from "effect";
import { TEST_OWNER } from "../src/dev/seed/people";
import { SCENARIO_NAMES, seedScenario } from "../src/dev/seed/scenarios";
import { seedOrgWith } from "../src/dev/seed/test-org";

const SeedLive = Layer.mergeAll(
  MailAccountsLive,
  AiStoreLive,
  ComposeStoreLive,
  LabelStoreLive,
  DraftStoreLive
).pipe(
  Layer.provideMerge(MailStoreLive),
  Layer.provideMerge(CryptoLive),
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
