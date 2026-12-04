import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Duration, Effect, Layer, Schema } from "effect";
import { CHAT_SEED_MODES, seedChat } from "../src/dev/seed/chat/seed-chat";
import { TEST_OWNER } from "../src/dev/seed/people";

const SeedLive = Layer.mergeAll(ChatAccountsLive, ChatStoreLive).pipe(
  Layer.provideMerge(WorkspaceCryptoLive),
  Layer.provideMerge(DatabaseLive),
  Layer.provideMerge(DatabaseConfigLive)
);

const mode = Schema.decodeUnknownSync(Schema.Literal(...CHAT_SEED_MODES))(
  process.argv[2] ?? "canonical"
);

BunRuntime.runMain(
  seedChat(mode).pipe(
    Effect.timed,
    Effect.tap(([elapsed, seeded]) =>
      Console.log(
        `seeded chat ${mode} for ${TEST_OWNER.email}: workspace ${seeded.workspaceId}, ${seeded.changes} board changes in ${Math.round(Duration.toMillis(elapsed))}ms`
      )
    ),
    Effect.provide(SeedLive)
  )
);
