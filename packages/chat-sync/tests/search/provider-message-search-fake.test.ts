import { expect, test } from "bun:test";
import type { ChatProviderError } from "@avazal/chat/domain/errors";
import { SlackFake, SlackFakeLive } from "@avazal/fakes/slack/slack-fake";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Transient } from "@avazal/schema/providers/errors";
import { Effect, Option, Schema } from "effect";
import { memberChanges } from "../../../slack/src/mapping/member";
import { makeSearch } from "../../../slack/src/provider/reads/slack-search";
import { UserInfo } from "../../../slack/src/schemas/responses";
import type { SessionCall } from "../../../slack/src/transport/wire";
import { providerMessageRead } from "../../src/services/search/provider-message-read";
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
      const posted = yield* fake.post({
        channel: publicId,
        user: "U0BOB",
        text: "needle public",
      });
      const reply = yield* fake.reply({
        channel: publicId,
        user: "U0BOB",
        threadTs: posted.ts,
        text: "needle reply",
      });
      const secret = yield* fake.post({
        channel: "C0SECRET",
        user: "U0ALICE",
        text: "needle private",
      });
      const forUser = (user: string, privateAllowed = user === "U0ALICE") =>
        Effect.gen(function* () {
          const token = yield* fake.grantToken(user, [
            "search:read",
            "users:read",
            "channels:read",
            "channels:history",
            "groups:history",
          ]);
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
              if (!raw.ok) {
                return yield* new Transient({
                  reason: `slack ${method} ${raw.error}`,
                });
              }
              return {
                result: yield* Schema.decodeUnknown(schema)(raw).pipe(
                  Effect.orDie
                ),
                self: ExternalId.make(user),
              };
            });
          const chat = {
            ...makeSearch(read),
            memberInfo: (memberId: ExternalId) =>
              read("users.info", { user: memberId }, UserInfo).pipe(
                Effect.map(({ result }) => ({
                  changes: memberChanges(result.user),
                  next: Option.none<string>(),
                }))
              ),
          };
          const writer = {
            run: (use: (session: typeof chat) => unknown) => use(chat),
          } as Writer;
          const page = yield* providerMessageSearch(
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
          const restored = yield* providerMessageRead(writer, {
            workspaceId: ChatWorkspaceId.make("chws_one"),
            conversationId: ExternalId.make(publicId),
            messageId: ExternalId.make(posted.ts),
          });
          expect(restored.message?.messageId).toBe(ExternalId.make(posted.ts));
          expect(restored.message?.channelName).toBe("unimported");
          expect(restored.members).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                externalId: "U0BOB",
                name: "Bob Baker",
              }),
            ])
          );
          const restoredReply = yield* providerMessageRead(writer, {
            workspaceId: ChatWorkspaceId.make("chws_one"),
            conversationId: ExternalId.make(publicId),
            messageId: ExternalId.make(reply.ts),
            threadRootId: ExternalId.make(posted.ts),
          });
          expect(restoredReply.message?.messageId).toBe(
            ExternalId.make(reply.ts)
          );
          expect(restoredReply.message?.threadRootId).toBe(
            ExternalId.make(posted.ts)
          );
          const bareReply = yield* providerMessageRead(writer, {
            workspaceId: ChatWorkspaceId.make("chws_one"),
            conversationId: ExternalId.make(publicId),
            messageId: ExternalId.make(reply.ts),
          });
          expect(bareReply.message?.messageId).toBe(ExternalId.make(reply.ts));
          expect(bareReply.message?.threadRootId).toBe(
            ExternalId.make(posted.ts)
          );
          expect(bareReply.message?.url).toContain(`thread_ts=${posted.ts}`);
          const missing = yield* providerMessageRead(writer, {
            workspaceId: ChatWorkspaceId.make("chws_one"),
            conversationId: ExternalId.make(publicId),
            messageId: ExternalId.make("1.000000"),
          });
          expect(missing).toEqual({
            message: null,
            members: [],
            provider: "searched",
          });
          const privateRead = yield* providerMessageRead(writer, {
            workspaceId: ChatWorkspaceId.make("chws_one"),
            conversationId: ExternalId.make("C0SECRET"),
            messageId: ExternalId.make(secret.ts),
          });
          expect(privateRead.message === null).toBe(!privateAllowed);
          return page;
        });
      const alice = yield* forUser("U0ALICE");
      const bob = yield* forUser("U0BOB");
      expect(alice.members).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ externalId: "U0BOB", name: "Bob Baker" }),
        ])
      );
      expect(alice.remoteMessages?.map((hit) => hit.conversationId)).toEqual(
        expect.arrayContaining(["CUNIMPORTED", "C0SECRET"])
      );
      expect(
        bob.remoteMessages?.every((hit) => hit.conversationId === "CUNIMPORTED")
      ).toBe(true);
      expect(bob.remoteMessages).toHaveLength(2);
      expect(bob.remoteMessages?.[0]?.channelName).toBe("unimported");
      yield* fake.leave({ channel: "C0SECRET", user: "U0ALICE" });
      const revoked = yield* forUser("U0ALICE", false);
      expect(
        revoked.remoteMessages?.some((hit) => hit.conversationId === "C0SECRET")
      ).toBe(false);
      expect((yield* fake.conversation(publicId))?.members.has("U0ALICE")).toBe(
        false
      );
    }).pipe(Effect.provide(SlackFakeLive))
  ));
