import { expect, test } from "bun:test";
import type {
  ChatProviderShape,
  ChatSession,
} from "@avazal/chat/ports/chat-provider";
import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatFile } from "@avazal/db/schema";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Deferred, Effect, Fiber, Option, Redacted } from "effect";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess } from "../connections/provider-access";
import { makeFreshReads } from "../surfaces/fresh-reads";
import { ListReads } from "../surfaces/list-reads";
import { SyncStore, type SyncWorkspace } from "../sync-store";
import type { WriteError } from "../writes/write-context";
import { taskSnapshots } from "./task-snapshots";

const ACCOUNT = ChatAccountId.make("chac_snapshot");
const FILE = ExternalId.make("F1");
const WORKSPACE: SyncWorkspace = {
  externalId: ExternalId.make("T1"),
  historyDays: 30,
  id: ChatWorkspaceId.make("chws_snapshot"),
  importMode: "all",
  organizationId: "org",
  provider: "slack",
  retentionDays: null,
  status: "live",
};
const CONTENT: TaskContent = {
  capabilities: { create: true, comments: "native" },
  defaultView: null,
  views: [],
  fields: [],
  tasks: [],
  title: "Empty list",
};
const ACCOUNTS = [{ id: ACCOUNT, memberId: ExternalId.make("U1") }];

const fixture = (
  fetch: Effect.Effect<TaskContent>,
  onLoad = () => Promise.resolve()
) => {
  let loads = 0;
  let replacements = 0;
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === chatFile) {
            return Promise.resolve([{ mode: "list" }]);
          }
          loads += 1;
          return onLoad().then(() => []);
        },
      }),
    }),
    transaction: async (use: (tx: unknown) => Promise<void>) => {
      await use({
        execute: () => Promise.resolve(),
        select: db.select,
        update: () => ({
          set: () => ({ where: () => Promise.resolve() }),
        }),
      });
      replacements += 1;
    },
  } as unknown as typeof Database.Service;
  const sealed = {
    open: () => Effect.succeed([]),
    seal: () => Effect.succeed([]),
  } as unknown as typeof SealedTables.Service;
  const access = ProviderAccess.of({
    asAccount: (_workspace, _account, use) =>
      use(
        { tasks: () => fetch } as unknown as ChatSession,
        {} as ChatProviderShape,
        Redacted.make("test")
      ).pipe(Effect.orDie, Effect.map(Option.some)),
    provider: () => Effect.die("unused"),
  });
  return {
    service: taskSnapshots.pipe(
      Effect.provideService(Database, db),
      Effect.provideService(SealedTables, sealed),
      Effect.provideService(ProviderAccess, access),
      Effect.provideService(ChatJobs, { enqueue: () => Effect.die("unused") }),
      Effect.provideService(SyncStore, {
        workspace: () => Effect.succeed(Option.some(WORKSPACE)),
        activeAccounts: () => Effect.succeed(ACCOUNTS),
      } as unknown as typeof SyncStore.Service)
    ),
    counts: () => ({ loads, replacements }),
  };
};

test.each([
  true,
  false,
])("snapshot persistence runs with ListReads present=%s", async (present) => {
  const setup = fixture(Effect.succeed(CONTENT));
  await Effect.runPromise(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<TaskContent, WriteError>(
        "30 seconds"
      );
      const service = yield* present
        ? setup.service.pipe(Effect.provideService(ListReads, reads))
        : setup.service;
      yield* service.refresh(WORKSPACE, ACCOUNTS, FILE, undefined);
    })
  );
  expect(setup.counts()).toEqual({ loads: 1, replacements: 1 });
});

test.each([
  "refresh",
  "snapshot",
] as const)("%s invalidated during its provider fetch never loads or replaces durable rows", async (method) => {
  const counts = await Effect.runPromise(
    Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const setup = fixture(
        Deferred.succeed(started, undefined).pipe(
          Effect.zipRight(Deferred.await(release)),
          Effect.as(CONTENT)
        )
      );
      const reads = yield* makeFreshReads<TaskContent, WriteError>(
        "30 seconds"
      );
      const service = yield* setup.service.pipe(
        Effect.provideService(ListReads, reads)
      );
      const snapshot = yield* Effect.fork(
        method === "refresh"
          ? service.refresh(WORKSPACE, ACCOUNTS, FILE, undefined)
          : service.snapshot(WORKSPACE.id, FILE)
      );
      yield* Deferred.await(started);
      yield* reads.patch(FILE, (content) => content);
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(snapshot);
      return setup.counts();
    })
  );
  expect(counts).toEqual({ loads: 0, replacements: 0 });
});

test("an accepted snapshot holds the cache lock throughout durable load and replacement", async () => {
  const outcome = await Effect.runPromise(
    Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      let settle: () => void = () => undefined;
      const pending = new Promise<void>((resolve) => {
        settle = resolve;
      });
      const setup = fixture(Effect.succeed(CONTENT), () => {
        Effect.runSync(Deferred.succeed(started, undefined));
        return pending;
      });
      const reads = yield* makeFreshReads<TaskContent, WriteError>(
        "30 seconds"
      );
      const service = yield* setup.service.pipe(
        Effect.provideService(ListReads, reads)
      );
      const snapshot = yield* Effect.fork(
        service.refresh(WORKSPACE, ACCOUNTS, FILE, undefined)
      );
      yield* Deferred.await(started);
      const patch = yield* Effect.fork(reads.patch(FILE, (content) => content));
      yield* Effect.yieldNow();
      const blocked = Option.isNone(yield* Fiber.poll(patch));
      yield* Effect.sync(settle);
      yield* Fiber.join(snapshot);
      yield* Fiber.join(patch);
      return { blocked, ...setup.counts() };
    })
  );
  expect(outcome).toEqual({ blocked: true, loads: 1, replacements: 1 });
});
