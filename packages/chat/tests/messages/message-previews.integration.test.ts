import { expect } from "bun:test";
import type { MessageThread } from "@avazal/schema/chat/messages/message";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { ChatLookups } from "../../src/repositories/chat-lookups";
import { ChatReads } from "../../src/repositories/chat-reads";
import {
  ChatTestLive,
  conversation,
  joined,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "../chat-fixtures";

const CHANNEL = x("C0PREVIEWS");

const replyTo = (rootId: string, broadcast: boolean): MessageThread => ({
  rootId: x(rootId),
  replyCount: 0,
  replyMemberIds: [],
  latestReplyAt: null,
  broadcast,
  locked: false,
});

const share = (messageId: string) => ({
  _tag: "MessageShare" as const,
  conversationExternalId: CHANNEL,
  messageId: x(messageId),
  preview: { authorName: "Maya Chen", text: "Shared text" },
});

it.layer(ChatTestLive)("message previews", (it) => {
  it.effect(
    "broadcast replies carry their root's text and shares carry the original's reply count",
    () =>
      Effect.gen(function* () {
        const { owner, accountId, apply } = yield* setUpWorkspace("previews");
        yield* apply([conversation(CHANNEL), joined(CHANNEL)]);
        yield* apply(
          [
            message(
              "100",
              "  Moving the review to 10:30,\n\nthe room is booked  "
            ),
            message("101", "10:30 works", { thread: replyTo("100", true) }),
            message("102", "see you there", {
              thread: replyTo("100", false),
            }),
            message("201", "orphan broadcast", {
              thread: replyTo("200", true),
            }),
            message("300", "look at this", { attachments: [share("100")] }),
            message("301", "and this", { attachments: [share("999")] }),
          ].map((incoming) => upsert(incoming, CHANNEL))
        );
        const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
          CHANNEL,
        ]);
        const conversationId = Option.getOrThrow(
          Option.fromNullable(ids.get(CHANNEL))
        );
        const page = Option.getOrThrow(
          yield* (yield* ChatReads).messages(owner, conversationId, {})
        );
        expect(
          page.messages.map((entry) => ({
            id: entry.id,
            rootPreview: entry.thread?.rootPreview,
            shares: entry.attachments.map((attachment) =>
              attachment._tag === "MessageShare"
                ? attachment.preview?.replyCount
                : attachment._tag
            ),
          }))
        ).toEqual([
          { id: x("100"), rootPreview: null, shares: [] },
          {
            id: x("101"),
            rootPreview: "Moving the review to 10:30, the room is booked",
            shares: [],
          },
          { id: x("201"), rootPreview: null, shares: [] },
          { id: x("300"), rootPreview: undefined, shares: [2] },
          { id: x("301"), rootPreview: undefined, shares: [null] },
        ]);
      })
  );

  it.effect("thread roots carry the latest face each app replied with", () =>
    Effect.gen(function* () {
      const { owner, accountId, apply } = yield* setUpWorkspace("reply-apps");
      const persona = (name: string) => ({
        _tag: "App" as const,
        appId: x("A0CAPY"),
        name,
        iconUrl: `https://example.com/${name}.png`,
        iconEmoji: null,
        memberId: x("U0CAPYBOT"),
      });
      yield* apply([conversation(CHANNEL), joined(CHANNEL)]);
      yield* apply(
        [
          message("400", "captain=kumiko"),
          message("401", "Sent to captain.", {
            author: persona("captain"),
            thread: replyTo("400", false),
          }),
          message("402", "Sent to kumiko.", {
            author: persona("kumiko"),
            thread: replyTo("400", false),
          }),
          message("403", "thanks", { thread: replyTo("400", false) }),
        ].map((incoming) => upsert(incoming, CHANNEL))
      );
      const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
        CHANNEL,
      ]);
      const conversationId = Option.getOrThrow(
        Option.fromNullable(ids.get(CHANNEL))
      );
      const page = Option.getOrThrow(
        yield* (yield* ChatReads).messages(owner, conversationId, {})
      );
      const { _tag, ...kumiko } = persona("kumiko");
      expect(page.messages.map((entry) => entry.thread?.replyApps)).toEqual([
        [kumiko],
      ]);
    })
  );

  it.effect(
    "an app reply posted under a custom name takes its bot user's id",
    () =>
      Effect.gen(function* () {
        const { owner, accountId, apply } =
          yield* setUpWorkspace("reply-app-bot");
        const suzy = {
          _tag: "App" as const,
          appId: x("A0CAPY"),
          name: "Suzy",
          iconUrl: "https://example.com/suzy.png",
          iconEmoji: null,
          memberId: null,
        };
        yield* apply([
          conversation(CHANNEL),
          joined(CHANNEL),
          {
            _tag: "MemberUpserted",
            member: {
              externalId: x("U0CAPYBOT"),
              orgExternalId: null,
              kind: "bot",
              appId: x("A0CAPY"),
              name: "capy",
              displayName: null,
              title: null,
              email: null,
              avatarUrl: null,
              avatarImages: [],
              timeZone: null,
              pronouns: null,
              fields: [],
              status: null,
              deleted: false,
              guest: false,
              admin: false,
            },
          },
        ]);
        yield* apply(
          [
            message("500", "alert"),
            message("501", "Picked up", {
              author: suzy,
              thread: replyTo("500", false),
            }),
          ].map((incoming) => upsert(incoming, CHANNEL))
        );
        const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
          CHANNEL,
        ]);
        const conversationId = Option.getOrThrow(
          Option.fromNullable(ids.get(CHANNEL))
        );
        const page = Option.getOrThrow(
          yield* (yield* ChatReads).messages(owner, conversationId, {})
        );
        const { _tag, ...app } = suzy;
        expect(page.messages.map((entry) => entry.thread?.replyApps)).toEqual([
          [{ ...app, memberId: x("U0CAPYBOT") }],
        ]);
      })
  );

  it.effect("a captain reply without a bot user keeps its bot id", () =>
    Effect.gen(function* () {
      const { owner, accountId, apply } =
        yield* setUpWorkspace("reply-app-bot-id");
      const waguri = {
        _tag: "App" as const,
        appId: x("A0CAPY"),
        name: "waguri",
        iconUrl: "https://capy.ai/uploads/waguri.png",
        iconEmoji: null,
        memberId: null,
        botId: x("B0CAPY"),
      };
      yield* apply([conversation(CHANNEL), joined(CHANNEL)]);
      yield* apply(
        [
          message("600", "captain=waguri"),
          message("601", "Sent to waguri.", {
            author: waguri,
            thread: replyTo("600", false),
          }),
        ].map((incoming) => upsert(incoming, CHANNEL))
      );
      const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
        CHANNEL,
      ]);
      const conversationId = Option.getOrThrow(
        Option.fromNullable(ids.get(CHANNEL))
      );
      const page = Option.getOrThrow(
        yield* (yield* ChatReads).messages(owner, conversationId, {})
      );
      const { _tag, ...app } = waguri;
      expect(
        page.messages.map((entry) => [
          entry.thread?.replyMemberIds,
          entry.thread?.replyApps,
        ])
      ).toEqual([[[x("B0CAPY")], [app]]]);
    })
  );
});
