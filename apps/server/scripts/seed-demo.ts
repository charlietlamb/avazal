import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer } from "effect";
import { AgentsSeedLive } from "../src/dev/seed/demo/agents";
import { CalendarSeedLive } from "../src/dev/seed/demo/calendar";
import { ContactsSeedLive } from "../src/dev/seed/demo/contacts";
import { FilesSeedLive } from "../src/dev/seed/demo/files";
import { seedDemo } from "../src/dev/seed/demo/seed-demo";

const SeedLive = Layer.mergeAll(
  ChatStoreLive,
  AgentsSeedLive,
  CalendarSeedLive,
  ContactsSeedLive,
  FilesSeedLive
).pipe(
  Layer.provideMerge(WorkspaceCryptoLive),
  Layer.provideMerge(DatabaseLive),
  Layer.provideMerge(DatabaseConfigLive)
);

BunRuntime.runMain(
  seedDemo.pipe(
    Effect.tap((context) =>
      Console.log(
        `seeded demo surfaces in organization ${context.owner.organizationId}`
      )
    ),
    Effect.provide(SeedLive)
  )
);
