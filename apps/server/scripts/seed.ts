import { AiStoreLive } from "@avazal/ai/ai-store";
import { ComposeStoreLive } from "@avazal/ai/compose-store";
import { DraftStoreLive } from "@avazal/ai/draft-store";
import { LabelStoreLive } from "@avazal/ai/label-store";
import { AuthConfigLive } from "@avazal/auth/config";
import { SecretBoxLive } from "@avazal/auth/secret-box";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer } from "effect";
import { TEST_OWNER } from "../src/dev/seed/people";
import { seedTestOrg } from "../src/dev/seed/test-org";

const SeedLive = Layer.mergeAll(
  MailStoreLive,
  MailAccountsLive,
  AiStoreLive,
  ComposeStoreLive,
  LabelStoreLive,
  DraftStoreLive,
  SecretBoxLive.pipe(Layer.provide(AuthConfigLive))
).pipe(
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

BunRuntime.runMain(
  seedTestOrg.pipe(
    Effect.tap((owner) =>
      Console.log(
        `seeded ${TEST_OWNER.email} in organization ${owner.organizationId}`
      )
    ),
    Effect.provide(SeedLive)
  )
);
