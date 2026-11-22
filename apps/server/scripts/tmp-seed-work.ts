import { CryptoLive } from "@avazal/crypto/layers";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { chatWorkspace, mailAccount } from "@avazal/db/schema";
import { Documents } from "@avazal/documents/documents";
import { BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";
import type { DemoContext } from "../src/dev/seed/demo/context";
import { FilesSeedLive, seedFiles } from "../src/dev/seed/demo/files";
import { seedSavedLater } from "../src/dev/seed/demo/saved-later";
import { seedSlackImport } from "../src/dev/seed/demo/slack-import";
import { seedWork } from "../src/dev/seed/demo/work";
import { upsertIdentity } from "../src/dev/seed/test-org";

const program = Effect.gen(function* () {
  const db = yield* Database;
  const now = new Date();
  const owner = yield* upsertIdentity(now);
  const [account] = yield* Effect.promise(() => db.select().from(mailAccount));
  const [workspace] = yield* Effect.promise(() =>
    db.select().from(chatWorkspace)
  );
  const context = {
    owner,
    now,
    mailAccountId: account?.id,
    chatWorkspaceId: workspace?.id,
  } as DemoContext;
  yield* seedFiles(context);
  yield* seedWork(context);
  yield* seedSlackImport(context);
  yield* seedSavedLater(context);
  const documents = yield* Documents;
  const member = {
    _tag: "Member",
    userId: owner.userId,
    organizationId: owner.organizationId,
  } as never;
  const list = yield* documents.list(member).pipe(Effect.orDie);
  console.log(list.map((node) => `${node.kind} ${node.name}`));
});

BunRuntime.runMain(
  program.pipe(
    Effect.provide(
      FilesSeedLive.pipe(
        Layer.provideMerge(CryptoLive),
        Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
      )
    )
  )
);
