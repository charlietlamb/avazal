import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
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
  Layer.provideMerge(CryptoLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

BunRuntime.runMain(
  seedDemo.pipe(
    Effect.tap((context) =>
      Console.log(
        `seeded demo surfaces in organization ${context.owner.organizationId} at ${context.now.toISOString()}`
      )
    ),
    Effect.provide(SeedLive)
  )
);
