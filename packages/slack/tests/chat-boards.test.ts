import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { APP_BLOCKS, FIXTURE_FILE } from "@avazal/fixtures/chat-board-blocks";
import { BOARD_ME, chatBoard } from "@avazal/fixtures/chat-boards";
import {
  ChatEmoji,
  ChatOrg,
  ConversationFields,
  MemberFields,
} from "@avazal/schema/chat/chat";
import { ChatFile, MessageFields } from "@avazal/schema/chat/messages/message";
import { Schema } from "effect";

const NOW = new Date("2026-10-24T11:00:00.000Z");
const board = chatBoard(NOW);

interface SlackElement {
  readonly elements?: readonly SlackElement[];
  readonly type: string;
}

const SlackElement: Schema.Schema<SlackElement> = Schema.Struct({
  type: Schema.String,
  elements: Schema.optional(
    Schema.Array(
      Schema.suspend((): Schema.Schema<SlackElement> => SlackElement)
    )
  ),
});

const SlackHistory = Schema.parseJson(
  Schema.Struct({
    history: Schema.Struct({
      messages: Schema.Array(
        Schema.Struct({
          ts: Schema.String,
          username: Schema.optional(Schema.String),
          text: Schema.String,
          blocks: Schema.optional(Schema.Array(Schema.Unknown)),
          metadata: Schema.optional(
            Schema.Struct({
              event_payload: Schema.Struct({
                name: Schema.optional(Schema.String),
              }),
            })
          ),
        })
      ),
    }),
  })
);

const fixture = Schema.decodeUnknownSync(SlackHistory)(
  readFileSync(resolve(import.meta.dir, "fixtures", FIXTURE_FILE), "utf8")
);

const byTs = new Map(
  fixture.history.messages.map((message) => [message.ts, message])
);

const SLACK_BLOCK_TO_DOMAIN: Record<string, string> = {
  rich_text_section: "Section",
  rich_text_list: "List",
  rich_text_quote: "Quote",
  rich_text_preformatted: "Code",
};

const SLACK_INLINE_TO_DOMAIN: Record<string, string> = {
  text: "Text",
  link: "Link",
  emoji: "Emoji",
  broadcast: "Broadcast",
  user: "MemberMention",
};

const messages = board.conversations.flatMap(
  (conversation) => conversation.messages
);
const named = (name: string) =>
  board.conversations.find((conversation) => conversation.fields.name === name);

test("every board record survives an encode and decode through the domain schemas", () => {
  const roundTrip = <A, I>(schema: Schema.Schema<A, I>, value: A) =>
    Schema.decodeUnknownSync(schema)(
      JSON.parse(JSON.stringify(Schema.encodeSync(schema)(value)))
    );
  for (const member of board.members) {
    expect(roundTrip(MemberFields, member)).toEqual(member);
  }
  for (const org of board.orgs) {
    expect(roundTrip(ChatOrg, org)).toEqual(org);
  }
  for (const emoji of board.emoji) {
    expect(roundTrip(ChatEmoji, emoji)).toEqual(emoji);
  }
  for (const conversation of board.conversations) {
    expect(roundTrip(ConversationFields, conversation.fields)).toEqual(
      conversation.fields
    );
  }
  expect(messages.filter((message) => message.pinned).length).toBe(1);
  for (const { files, pinned: _pinned, reactions, ...fields } of messages) {
    expect(roundTrip(MessageFields, fields)).toEqual(fields);
    for (const file of files) {
      expect(roundTrip(ChatFile, file)).toEqual(file);
    }
    expect(reactions.every((reaction) => reaction.memberIds.length > 0)).toBe(
      true
    );
  }
});

test("the board lists the Paper sidebar in order with its unread shape", () => {
  expect(
    board.conversations.map(
      (conversation) =>
        conversation.fields.name ?? conversation.fields.dmMemberId
    )
  ).toEqual([
    "general",
    "design",
    "eng",
    "billing-approvals",
    "customers",
    "leadership",
    "ext-northwind",
    "ext-paylark",
    "ext-skyhook",
    "ext-trackwell",
    "U0MAYA",
    "U0DANIEL",
    "U0PRIYA",
    "Maya, Daniel, Priya",
    "U0SARAH",
    "U0ANA",
    "U0CHARLIE",
  ]);
  expect(named("leadership")?.fields.kind).toBe("private");
  expect(named("ext-northwind")?.fields.shared).toBe("external");
  const unread = (name: string) => {
    const conversation = named(name);
    const cursor = conversation?.messages.find(
      (message) => message.id === conversation.lastReadId
    );
    return conversation?.messages.filter(
      (message) =>
        cursor !== undefined &&
        message.sentAt > cursor.sentAt &&
        (message.thread === null || message.thread.rootId === message.id) &&
        !(
          message.author._tag === "Member" &&
          message.author.memberId === BOARD_ME
        )
    ).length;
  };
  expect([
    unread("customers"),
    unread("ext-northwind"),
    unread("design"),
  ]).toEqual([2, 1, 2]);
});

test("message ids are unique within each conversation", () => {
  for (const conversation of board.conversations) {
    const ids = conversation.messages.map((message) => message.id);
    expect(new Set(ids).size).toBe(ids.length);
  }
});

test("app messages carry the Block Kit captured from the sandbox verbatim", () => {
  const appMessages = messages.flatMap((message) =>
    message.author._tag === "App" ? [message] : []
  );
  expect(
    [
      ...new Set(
        appMessages.map((message) =>
          message.author._tag === "App" ? message.author.name : ""
        )
      ),
    ].sort()
  ).toEqual(["Brindle Billing", "GitHub", "Lookout", "waguri"]);
  for (const entry of Object.values(APP_BLOCKS)) {
    const captured = byTs.get(entry.ts);
    expect(captured?.username).toBe(entry.username);
    expect(captured?.text).toBe(entry.text);
    expect<unknown>(entry.blocks).toEqual(captured?.blocks);
    const onBoard = appMessages.find((message) =>
      message.attachments.some(
        (attachment) =>
          attachment._tag === "ProviderBlocks" &&
          attachment.payload === entry.blocks
      )
    );
    expect(onBoard?.author._tag === "App" && onBoard.author.name).toBe(
      entry.username
    );
  }
});

test("the board's rich text mirrors the captured rich_text block element for element", () => {
  const captured = fixture.history.messages.find(
    (message) => message.metadata?.event_payload?.name === "rich-text"
  );
  const slackBlocks =
    Schema.decodeUnknownSync(Schema.Array(SlackElement))(
      captured?.blocks ?? []
    )[0]?.elements ?? [];
  const checklist = named("eng")?.messages.find(
    (message) => message.content.blocks.length === 4
  );
  expect<unknown>(checklist?.content.blocks.map((block) => block._tag)).toEqual(
    slackBlocks.map((block) => SLACK_BLOCK_TO_DOMAIN[block.type])
  );
  const firstSection = checklist?.content.blocks[0];
  expect<unknown>(
    firstSection?._tag === "Section" &&
      firstSection.inlines.map((inline) => inline._tag)
  ).toEqual(
    (slackBlocks[0]?.elements ?? []).map(
      (inline) => SLACK_INLINE_TO_DOMAIN[inline.type]
    )
  );
});
