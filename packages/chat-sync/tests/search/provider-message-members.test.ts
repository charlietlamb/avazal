import { expect, test } from "bun:test";
import { ProviderUnavailable, Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { SearchMatch } from "@avazal/chat/ports/chat-provider-types";
import {
  RemoteMessagePage,
  SearchPage,
  type SearchParams,
} from "@avazal/schema/chat/api/search";
import { Member } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { Duration, Effect, Option, Schema } from "effect";
import { memberChanges } from "../../../slack/src/mapping/member";
import { SlackUser } from "../../../slack/src/schemas/user";
import { providerMessageRead } from "../../src/services/search/provider-message-read";
import { providerMessageSearch } from "../../src/services/search/provider-message-search";
import type { Writer } from "../../src/services/writes/write-context";

const params: SearchParams = {
  workspaceId: ChatWorkspaceId.make("chws_one"),
  q: "needle",
  type: "messages",
  threads: false,
  sort: "relevant",
  limit: 20,
  provider: "always",
};
const match = (authorId: ExternalId | null): SearchMatch => ({
  conversationId: ExternalId.make("CUNIMPORTED"),
  messageId: ExternalId.make("1720000000.123456"),
  sentAt: new Date("2024-07-03"),
  authorId,
  content: { blocks: [] },
  threadRootId: null,
  channelName: "unimported",
});
const unseen = ExternalId.make("UUNSEEN");
const target = {
  workspaceId: params.workspaceId,
  conversationId: match(unseen).conversationId,
  messageId: match(unseen).messageId,
};
const memberPage = (id: ExternalId) => ({
  changes: memberChanges(
    Schema.decodeUnknownSync(SlackUser)({
      id,
      real_name: "Previously unseen author",
      profile: {
        display_name: "Unseen",
        image_72: "https://example.com/avatar.png",
      },
    })
  ),
  next: Option.none<string>(),
});
const writer = (
  memberInfo: ChatSession["memberInfo"],
  matches: readonly SearchMatch[] = [match(unseen)]
): Writer =>
  ({
    run: (use) =>
      use({
        searchMessages: () =>
          Effect.succeed({ matches, total: matches.length }),
        lookupMessage: () => Effect.succeed(matches[0] ?? null),
        memberInfo,
      } as unknown as ChatSession).pipe(
        Effect.mapError(() => new Rejected({ reason: "provider rejected" }))
      ),
  }) as Writer;

test("hydrates a previously unseen author in search and saved-reference reads", async () => {
  const remote = writer((id) => Effect.succeed(memberPage(id)));
  const page = await Effect.runPromise(
    providerMessageSearch(remote, params, null)
  );
  const saved = await Effect.runPromise(providerMessageRead(remote, target));
  expect(page.provider).toBe("searched");
  expect(saved.provider).toBe("searched");
  expect(page.members).toEqual(saved.members ?? []);
  expect(
    Schema.decodeUnknownSync(RemoteMessagePage)(
      Schema.encodeSync(RemoteMessagePage)(saved)
    )
  ).toEqual(saved);
  expect(page.members).toHaveLength(1);
  expect(Schema.decodeUnknownSync(Member)(page.members[0])).toMatchObject({
    workspaceId: params.workspaceId,
    externalId: unseen,
    name: "Previously unseen author",
    avatarUrl: "https://example.com/avatar.png",
  });
});

test("deduplicates authors, ignores anonymous matches and hydrates only the bounded page with eight concurrent lookups", async () => {
  const ids = Array.from({ length: 25 }, (_, i) => ExternalId.make(`U${i}`));
  const calls: ExternalId[] = [];
  let active = 0;
  let peak = 0;
  const remote = writer(
    (id) =>
      Effect.gen(function* () {
        calls.push(id);
        active++;
        peak = Math.max(peak, active);
        yield* Effect.sleep("1 millis");
        active--;
        return memberPage(id);
      }),
    [match(null), match(ids[0] ?? unseen), ...ids.map(match)]
  );
  const page = await Effect.runPromise(
    providerMessageSearch(remote, params, null)
  );
  expect(page.remoteMessages).toHaveLength(20);
  expect(calls).toHaveLength(18);
  expect(new Set(calls).size).toBe(18);
  expect(peak).toBe(8);
  expect(page.members).toHaveLength(18);
});

test.each([
  new Transient({ reason: "offline" }),
  new RateLimited({ retryAfter: Duration.seconds(1) }),
  new ProviderUnavailable({ provider: "slack" }),
])("author lookup failure keeps authorized messages and omits unavailable profiles: %s", async (error) => {
  const remote = writer(
    (id) =>
      id === unseen ? Effect.fail(error) : Effect.succeed(memberPage(id)),
    [match(unseen), match(ExternalId.make("UKNOWN"))]
  );
  const page = await Effect.runPromise(
    providerMessageSearch(remote, params, null)
  );
  expect(page.provider).toBe("searched");
  expect(page.remoteMessages).toHaveLength(2);
  expect(page.members.map((member) => member.externalId)).toEqual([
    ExternalId.make("UKNOWN"),
  ]);
  const saved = await Effect.runPromise(providerMessageRead(remote, target));
  expect(saved.provider).toBe("searched");
  expect(saved.message?.messageId).toBe(target.messageId);
  expect(saved.members).toEqual([]);
});

test("revoked credentials during author hydration fail closed for search and saved-reference reads", async () => {
  const remote = writer(() => Effect.fail(new AuthRevoked()));
  const page = await Effect.runPromise(
    providerMessageSearch(remote, params, null)
  );
  expect(page.provider).toBe("unavailable");
  expect(page.remoteMessages).toEqual([]);
  expect(page.members).toEqual([]);
  const saved = await Effect.runPromise(providerMessageRead(remote, target));
  expect(saved.provider).toBe("unavailable");
  expect(saved.message).toBeNull();
  expect(saved.members ?? []).toEqual([]);
});

test("empty search and missing-message responses never request author profiles", async () => {
  let calls = 0;
  const remote = writer(() => {
    calls++;
    return Effect.die("must not hydrate absent messages");
  }, []);
  expect(
    (await Effect.runPromise(providerMessageSearch(remote, params, null)))
      .members
  ).toEqual([]);
  expect(
    (await Effect.runPromise(providerMessageRead(remote, target))).members
  ).toEqual([]);
  expect(calls).toBe(0);
});

test("remote message schema accepts older responses without author hydration", () => {
  const legacy = { message: null, provider: "searched" } as const;
  expect(Schema.decodeUnknownSync(RemoteMessagePage)(legacy)).toEqual(legacy);
});

test("search and reference schemas retain app authors and structured content", async () => {
  const app: SearchMatch = {
    ...match(null),
    author: {
      _tag: "App",
      appId: ExternalId.make("AHELPER"),
      name: "Helper persona",
      iconUrl: "https://example.com/helper.png",
      iconEmoji: ":robot:",
      memberId: null,
    },
    content: {
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "Text", text: "Approved", style: { bold: true } }],
        },
      ],
    },
  };
  const remote = writer(() => Effect.die("app needs no member lookup"), [app]);
  const page = await Effect.runPromise(
    providerMessageSearch(remote, params, null)
  );
  const saved = await Effect.runPromise(providerMessageRead(remote, target));
  const decodedSearch = Schema.decodeUnknownSync(SearchPage)(
    Schema.encodeSync(SearchPage)(page)
  );
  const decodedRead = Schema.decodeUnknownSync(RemoteMessagePage)(
    Schema.encodeSync(RemoteMessagePage)(saved)
  );
  expect(decodedSearch.remoteMessages?.[0]?.author).toEqual(app.author);
  expect(decodedRead.message?.author).toEqual(app.author);
  expect(decodedRead.message?.content).toEqual(app.content);
});
