import type { ChatChange, IncomingMessage } from "@avazal/chat/changes";
import { ChatAccounts, ChatAccountsLive } from "@avazal/chat/chat-accounts";
import {
  ChatDirectory,
  ChatDirectoryLive,
  type ChatDirectoryShape,
} from "@avazal/chat/chat-directory";
import { ChatStore, ChatStoreLive } from "@avazal/chat/chat-store";
import { SEARCH_PAGE, type SearchPlan } from "@avazal/chat/search-plan";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfig } from "@avazal/db/config";
import { migrationsFolder } from "@avazal/db/migrations";
import {
  chatAccount,
  chatConversation,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  ChatAccountId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { seedOrganization } from "@avazal/testing/fixtures";
import { adminQuery } from "@avazal/testing/test-database";
import { BunRuntime } from "@effect/platform-bun";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Console, Duration, Effect, Layer, Redacted, Schema } from "effect";

const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
const toConversationId = Schema.decodeUnknownSync(ConversationId);
const MESSAGES = Number(process.env.BENCH_MESSAGES ?? 200_000);
const QUERIES = Number(process.env.BENCH_QUERIES ?? 300);
const BATCH = 500;
const CHANNELS = 40;
const AUTHORS = 60;
const VOCABULARY_SIZE = 6000;
const LABEL = process.env.BENCH_LABEL ?? "current";
const ADMIN = "postgres://postgres:postgres@127.0.0.1:5433/postgres";
const DATABASE = `bench_chat_search_${LABEL.replace(/\W/g, "_")}`;
const START = Date.UTC(2024, 0, 1);
const SPAN = 730 * 24 * 3600 * 1000;

const random = (() => {
  let seed = 20_261_025;
  return () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
})();
const pick = <A>(items: readonly A[]) =>
  items[Math.floor(random() * items.length)] as A;
const zipf = (size: number) => Math.floor(size ** random()) - 1;

const SYLLABLES = [
  "ka",
  "lo",
  "mi",
  "ne",
  "ro",
  "ta",
  "vi",
  "su",
  "de",
  "pa",
  "zo",
  "re",
  "an",
  "el",
  "is",
  "or",
];
const vocabulary = Array.from({ length: VOCABULARY_SIZE }, (_, index) => {
  const length = 2 + (index % 3);
  return (
    Array.from({ length }, () => pick(SYLLABLES)).join("") +
    (index % 7 === 0 ? String(index % 100) : "")
  );
});
const word = () => vocabulary[zipf(VOCABULARY_SIZE)] ?? "ka";

const x = (value: string) => ExternalId.make(value);
const channelId = (index: number) => x(`C${String(index).padStart(5, "0")}`);
const authorId = (index: number) => x(`U${String(index).padStart(5, "0")}`);
const ME = authorId(0);

const sentence = () => {
  const words = Array.from({ length: 6 + Math.floor(random() * 30) }, word);
  const link =
    random() < 0.15 ? ` https://${word()}.example.com/${word()}` : "";
  return `${words.join(" ")}${link}`;
};

const incoming = (index: number): IncomingMessage => {
  const sentAt = new Date(START + Math.floor((index / MESSAGES) * SPAN));
  return {
    id: x(
      `${Math.floor(sentAt.getTime() / 1000)}.${String(index).padStart(6, "0")}`
    ),
    sentAt,
    author: {
      _tag: "Member",
      memberId: authorId(Math.floor(random() * AUTHORS)),
    },
    kind: "message",
    system: null,
    content: {
      blocks: [
        { _tag: "Section", inlines: [{ _tag: "Text", text: sentence() }] },
      ],
    },
    attachments: [],
    thread: null,
    editedAt: null,
    restricted: null,
    fileIds: [],
  };
};

const channel = (index: number): ChatChange => ({
  _tag: "ConversationUpserted",
  conversation: {
    externalId: channelId(index),
    kind: "channel",
    name: `channel-${index}`,
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
  },
});

const QUERY_CLASSES = [
  "common word",
  "rare word",
  "two words",
  "phrase",
  "in channel",
  "from relevant",
];

const percentile = (samples: readonly number[], p: number) => {
  const sorted = [...samples].sort((a, b) => a - b);
  return (
    sorted[
      Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
    ] ?? 0
  );
};

type Viewer = Parameters<ChatDirectoryShape["search"]>[0];

const plans = (conversations: readonly ConversationId[]): SearchPlan[] => {
  const base: SearchPlan = {
    text: "",
    scope: "all",
    conversationId: null,
    fromMemberId: null,
    after: null,
    before: null,
    has: null,
    threadsOnly: false,
    sort: "newest",
    limit: SEARCH_PAGE,
  };
  return Array.from({ length: QUERIES }, (_, index): SearchPlan => {
    switch (index % 6) {
      case 0:
        return { ...base, text: vocabulary[Math.floor(random() * 20)] ?? "ka" };
      case 1:
        return {
          ...base,
          text: vocabulary[200 + Math.floor(random() * 3000)] ?? "ka",
        };
      case 2:
        return { ...base, text: `${word()} ${word()}` };
      case 3:
        return { ...base, text: `"${word()} ${word()}"` };
      case 4:
        return { ...base, text: word(), conversationId: pick(conversations) };
      default:
        return {
          ...base,
          text: word(),
          fromMemberId: authorId(Math.floor(random() * AUTHORS)),
          sort: "relevant",
        };
    }
  });
};

const seed = Effect.gen(function* () {
  const owner = yield* seedOrganization("bench");
  const accounts = yield* ChatAccounts;
  const workspaceId = yield* accounts.upsertWorkspace({
    organizationId: owner.organizationId,
    provider: "sandbox",
    externalId: x("T0BENCH"),
    name: "bench",
    domain: null,
    iconUrl: null,
    ownAppId: null,
    plan: null,
    status: "live",
  });
  yield* accounts.upsertAccount({
    workspaceId,
    organizationId: owner.organizationId,
    userId: owner.userId,
    authAccountId: null,
    memberExternalId: ME,
    scope: null,
    status: "active",
  });
  const store = yield* ChatStore;
  yield* store.apply(
    workspaceId,
    Array.from({ length: CHANNELS }, (_, index) => [
      channel(index),
      {
        _tag: "MembershipSet",
        conversationId: channelId(index),
        memberId: ME,
        state: "joined",
        at: new Date(0),
      } satisfies ChatChange,
    ]).flat()
  );
  let written = 0;
  const [elapsed] = yield* Effect.timed(
    Effect.gen(function* () {
      while (written < MESSAGES) {
        const size = Math.min(BATCH, MESSAGES - written);
        const changes: ChatChange[] = Array.from(
          { length: size },
          (_, offset) => ({
            _tag: "MessageUpserted",
            conversationId: channelId((written + offset) % CHANNELS),
            message: incoming(written + offset),
          })
        );
        yield* store.apply(workspaceId, changes);
        written += size;
      }
    })
  );
  const seconds = Duration.toMillis(elapsed) / 1000;
  yield* Console.log(
    `[${LABEL}] sync writes: ${MESSAGES} messages in ${seconds.toFixed(1)}s = ${Math.round(MESSAGES / seconds)} msg/s`
  );
  return workspaceId;
});

const program = Effect.gen(function* () {
  const db = yield* Database;
  yield* Effect.promise(() => migrate(db, { migrationsFolder }));
  const workspaceId = yield* seed;
  yield* Effect.promise(() => db.execute("ANALYZE"));
  const [row] = yield* Effect.promise(() =>
    db
      .select({
        accountId: chatAccount.id,
        memberId: chatAccount.memberExternalId,
        workspace: chatWorkspace,
      })
      .from(chatAccount)
      .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
      .where(eq(chatAccount.workspaceId, workspaceId))
  );
  if (row === undefined) {
    return yield* Effect.dieMessage("no bench account");
  }
  const viewer: Viewer = {
    accountId: toAccountId(row.accountId),
    memberId: x(row.memberId),
    workspace: row.workspace,
  };
  const conversations = (yield* Effect.promise(() =>
    db
      .select({ id: chatConversation.id })
      .from(chatConversation)
      .where(eq(chatConversation.workspaceId, workspaceId))
  )).map((conversation) => toConversationId(conversation.id));
  const directory = yield* ChatDirectory;
  const queries = plans(conversations);
  for (const plan of queries.slice(0, 30)) {
    yield* directory.search(viewer, plan);
  }
  const samples: number[] = [];
  const byClass = new Map<string, number[]>();
  let hits = 0;
  for (const [index, plan] of queries.entries()) {
    const [elapsed, result] = yield* Effect.timed(
      directory.search(viewer, plan)
    );
    const millis = Duration.toMillis(elapsed);
    samples.push(millis);
    const kind = QUERY_CLASSES[index % QUERY_CLASSES.length] ?? "other";
    byClass.set(kind, [...(byClass.get(kind) ?? []), millis]);
    hits += result.messages.length;
  }
  for (const [kind, times] of byClass) {
    yield* Console.log(
      `[${LABEL}]   ${kind.padEnd(14)} p50 ${percentile(times, 50).toFixed(2)}ms p95 ${percentile(times, 95).toFixed(2)}ms`
    );
  }
  yield* Console.log(
    `[${LABEL}] search over ${MESSAGES} messages, ${QUERIES} queries: p50 ${percentile(samples, 50).toFixed(2)}ms p95 ${percentile(samples, 95).toFixed(2)}ms p99 ${percentile(samples, 99).toFixed(2)}ms, ${hits} hits`
  );
});

const BenchDatabase = Layer.scoped(
  DatabaseConfig,
  Effect.acquireRelease(
    Effect.gen(function* () {
      yield* adminQuery(
        ADMIN,
        `DROP DATABASE IF EXISTS "${DATABASE}" WITH (FORCE)`
      );
      yield* adminQuery(ADMIN, `CREATE DATABASE "${DATABASE}"`);
      return {
        url: Redacted.make(
          `postgres://postgres:postgres@127.0.0.1:5433/${DATABASE}`
        ),
      };
    }),
    () =>
      process.env.BENCH_KEEP_DB === "1"
        ? Effect.void
        : adminQuery(
            ADMIN,
            `DROP DATABASE IF EXISTS "${DATABASE}" WITH (FORCE)`
          )
  )
);

const Live = Layer.mergeAll(
  ChatStoreLive,
  ChatAccountsLive,
  ChatDirectoryLive
).pipe(
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(DatabaseLive),
  Layer.provide(BenchDatabase)
);

BunRuntime.runMain(program.pipe(Effect.provide(Live)));
