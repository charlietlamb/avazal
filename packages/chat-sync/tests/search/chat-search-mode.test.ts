import { expect, test } from "bun:test";
import {
  ChatLookups,
  type ChatLookupsShape,
} from "@avazal/chat/repositories/chat-lookups";
import type { ConversationViewer } from "@avazal/chat/repositories/db/viewer";
import {
  ChatDirectory,
  type ChatDirectoryShape,
  type LocalSearch,
} from "@avazal/chat/repositories/members/chat-directory";
import type { SearchParams } from "@avazal/schema/chat/api/search";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { Effect, Layer, Option } from "effect";
import { ChatSearch, ChatSearchLive } from "../../src/services/chat-search";
import {
  WriteContext,
  type WriteContextShape,
  WriteNotFound,
  type Writer,
} from "../../src/services/writes/write-context";

const params: SearchParams = {
  workspaceId: ChatWorkspaceId.make("chws_allowed"),
  q: "needle",
  type: "messages",
  threads: false,
  sort: "relevant",
  limit: 20,
  provider: "always",
};
const session = {} as Session;
const makeLayer = (
  context: Pick<WriteContextShape, "inWorkspace">,
  viewer: Option.Option<ConversationViewer> = Option.none(),
  local: Effect.Effect<LocalSearch> = Effect.die(
    "local search must not suppress or limit authoritative search"
  )
) =>
  ChatSearchLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(WriteContext, context as WriteContextShape),
        Layer.succeed(ChatLookups, {
          conversationViewer: () => Effect.succeed(viewer),
        } as unknown as ChatLookupsShape),
        Layer.succeed(ChatDirectory, {
          search: () => local,
        } as unknown as ChatDirectoryShape)
      )
    )
  );

const search = (input: SearchParams, layer: ReturnType<typeof makeLayer>) =>
  Effect.runPromise(
    Effect.gen(function* () {
      return yield* (yield* ChatSearch).search(session, input);
    }).pipe(Effect.provide(layer), Effect.either)
  );

test("authoritative mode bypasses even a full cached page", async () => {
  let calls = 0;
  const writer = {
    run: () => {
      calls++;
      return Effect.succeed({ matches: [], total: 25 });
    },
  } as unknown as Writer;
  const result = await search(
    params,
    makeLayer({ inWorkspace: () => Effect.succeed(writer) })
  );
  expect(result._tag).toBe("Right");
  expect(calls).toBe(1);
});

test("local-only mode answers from stored messages without the provider", async () => {
  const writer = {
    run: () => Effect.die("local-only search must not call the provider"),
  } as unknown as Writer;
  const local: LocalSearch = {
    channels: [],
    conversations: [],
    counts: {
      messages: 0,
      dms: 0,
      files: 0,
      people: 0,
      channels: 0,
      canvases: 0,
    },
    files: [],
    members: [],
    messages: [],
    more: false,
    people: [],
  };
  const result = await search(
    { ...params, provider: "never" },
    makeLayer(
      { inWorkspace: () => Effect.succeed(writer) },
      Option.none(),
      Effect.succeed(local)
    )
  );
  expect(result._tag).toBe("Right");
  expect(result._tag === "Right" && result.right.provider).toBe("unused");
});

test("unauthorized workspace fails before provider or local search", async () => {
  const result = await search(
    params,
    makeLayer({ inWorkspace: () => Effect.fail(new WriteNotFound()) })
  );
  expect(result._tag).toBe("Left");
});

test("an inaccessible conversation filter fails closed instead of broadening search", async () => {
  const writer = {
    run: () => Effect.die("must not search"),
  } as unknown as Writer;
  const result = await search(
    { ...params, in: ConversationId.make("chcv_denied") },
    makeLayer({ inWorkspace: () => Effect.succeed(writer) })
  );
  expect(result._tag).toBe("Left");
});

test("a conversation from another workspace fails closed", async () => {
  const writer = {
    run: () => Effect.die("must not search"),
  } as unknown as Writer;
  const viewer = {
    workspace: { id: "chws_other" },
    conversation: { externalId: "COTHER" },
  } as ConversationViewer;
  const result = await search(
    { ...params, in: ConversationId.make("chcv_other") },
    makeLayer(
      { inWorkspace: () => Effect.succeed(writer) },
      Option.some(viewer)
    )
  );
  expect(result._tag).toBe("Left");
});

test("remote reference read validates workspace ownership before provider access", async () => {
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      return yield* (yield* ChatSearch).remoteMessage(session, {
        workspaceId: params.workspaceId,
        conversationId: ExternalId.make("CUNIMPORTED"),
        messageId: ExternalId.make("1720000000.123456"),
      });
    }).pipe(
      Effect.provide(
        makeLayer({ inWorkspace: () => Effect.fail(new WriteNotFound()) })
      ),
      Effect.either
    )
  );
  expect(result._tag).toBe("Left");
});
