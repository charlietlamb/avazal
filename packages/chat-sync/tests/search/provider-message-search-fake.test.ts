import { expect, test } from "bun:test";
import type { ChatProviderError } from "@avazal/chat/domain/errors";
import { SlackFake, SlackFakeLive } from "@avazal/fakes/slack/slack-fake";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";
import { makeSearch } from "../../../slack/src/provider/reads/slack-search";
import type { SessionCall } from "../../../slack/src/transport/wire";
import { providerMessageSearch } from "../../src/services/search/provider-message-search";
import type { Writer } from "../../src/services/writes/write-context";

test("Slack-authoritative results include unjoined public channels but isolate private messages by current user", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const publicId = yield* fake.addConversation({
        id: "CUNIMPORTED",
        name: "unimported",
        kind: "public_channel",
        members: ["U0BOB"],
      });
      yield* fake.post({
        channel: publicId,
        user: "U0BOB",
        text: "needle public",
      });
      yield* fake.post({
        channel: "C0SECRET",
        user: "U0ALICE",
        text: "needle private",
      });
      const forUser = (user: string) =>
        Effect.gen(function* () {
          const token = yield* fake.grantToken(user, ["search:read"]);
          const read: SessionCall<ChatProviderError> = (
            method,
            input,
            schema
          ) =>
            Effect.gen(function* () {
              const raw = yield* Effect.promise(async () => {
                const response = await fetch(`${fake.apiUrl}/${method}`, {
                  method: "POST",
                  headers: { authorization: `Bearer ${token}` },
                  body: new URLSearchParams(
                    Object.entries(input).flatMap(([key, value]) =>
                      value === undefined ? [] : [[key, String(value)]]
                    )
                  ),
                });
                return response.json();
              });
              return {
                result: yield* Schema.decodeUnknown(schema)(raw).pipe(
                  Effect.orDie
                ),
                self: ExternalId.make(user),
              };
            });
          const chat = makeSearch(read);
          const writer = {
            run: (use: (session: typeof chat) => unknown) => use(chat),
          } as Writer;
          return yield* providerMessageSearch(
            writer,
            {
              workspaceId: ChatWorkspaceId.make("chws_one"),
              q: "needle",
              type: "messages",
              threads: false,
              limit: 20,
              sort: "newest",
              provider: "always",
            },
            null
          );
        });
      const alice = yield* forUser("U0ALICE");
      const bob = yield* forUser("U0BOB");
      expect(alice.remoteMessages?.map((hit) => hit.conversationId)).toEqual(
        expect.arrayContaining(["CUNIMPORTED", "C0SECRET"])
      );
      expect(bob.remoteMessages?.map((hit) => hit.conversationId)).toEqual([
        ExternalId.make("CUNIMPORTED"),
      ]);
      expect(bob.remoteMessages?.[0]?.channelName).toBe("unimported");
    }).pipe(Effect.provide(SlackFakeLive))
  ));
