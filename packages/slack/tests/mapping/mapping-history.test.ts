import { describe, expect, test } from "bun:test";
import type { ChatChange, IncomingMessage } from "@avazal/chat/domain/changes";
import { APP_BLOCKS } from "@avazal/fixtures/chat-board-blocks";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import {
  historyChanges,
  messageChanges,
} from "../../src/mapping/history/from-history";
import { SlackMessage } from "../../src/schemas/messages/message";
import { MessagePage } from "../../src/schemas/responses";
import capture from "../fixtures/C0CBZASTGE8-1792885350506.json";
import human from "../fixtures/human-messages.json";
import system from "../fixtures/system-messages.json";

const channel = ExternalId.make("C0CBZASTGE8");
const id = (value: string) => ExternalId.make(value);
const page = Schema.decodeUnknownSync(MessagePage)(capture.history);
const changes = historyChanges(channel, page.messages);
const decodeMessage = Schema.decodeUnknownSync(SlackMessage);

const upserted = (all: readonly ChatChange[], ts: string): IncomingMessage => {
  const change = all.find(
    (item) => item._tag === "MessageUpserted" && item.message.id === ts
  );
  if (change?._tag !== "MessageUpserted") {
    throw new Error(`no MessageUpserted for ${ts}`);
  }
  return change.message;
};

const mapOne = (raw: unknown) => messageChanges(channel, decodeMessage(raw));

const sourceBlocks = (ts: string) =>
  page.messages.find((message) => message.ts === ts)?.blocks;

const section = (text: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
});

describe("historyChanges over the captured #billing-approvals page", () => {
  test("files, then every message upsert in page order, then reactions, so upserts batch", () => {
    const tags = changes.map((change) => change._tag);
    const runs = tags.filter((tag, index) => tag !== tags[index - 1]);
    expect(tags.filter((tag) => tag === "MessageUpserted")).toHaveLength(23);
    expect(tags.filter((tag) => tag === "ReactionsReplaced")).toHaveLength(23);
    expect(runs.filter((tag) => tag !== "FileUpserted")).toEqual([
      "MessageUpserted",
      "ReactionsReplaced",
    ]);
  });

  test("golden", () => {
    expect(changes).toMatchSnapshot();
  });

  test("an app post with blocks keeps the blocks array as ProviderBlocks", () => {
    const message = upserted(changes, "1792885327.955019");
    expect(message).toEqual({
      id: id("1792885327.955019"),
      sentAt: new Date(1_792_885_327_955),
      author: {
        _tag: "App",
        appId: id("A0CBL4DE4FM"),
        botId: id("B0CBS5SQP50"),
        name: "Brindle Billing",
        iconUrl: null,
        iconEmoji: ":brindle:",
        memberId: null,
      },
      kind: "app",
      system: null,
      content: section("Refund request: Northwind Ltd, $1,200.00"),
      attachments: [
        {
          _tag: "ProviderBlocks",
          provider: "slack",
          payload: APP_BLOCKS.refundRequest.blocks,
        },
      ],
      thread: null,
      editedAt: null,
      restricted: null,
      fileIds: [],
      pinned: false,
    });
    const [blocks] = message.attachments;
    expect(blocks?._tag === "ProviderBlocks" ? blocks.payload : null).toBe(
      sourceBlocks("1792885327.955019")
    );
  });

  test("a GBP post takes its name, icon and member from bot_profile", () => {
    expect(upserted(changes, "1792885341.564079").author).toEqual({
      _tag: "App",
      appId: id("A0CBL4DE4FM"),
      botId: id("B0CBS5SQP50"),
      name: "Avazal Dev",
      iconUrl: "https://a.slack-edge.com/80588/img/plugins/app/service_72.png",
      iconEmoji: null,
      memberId: id("U0CBQCDCYVC"),
    });
  });

  test("a rich_text-only post reads content from blocks and wraps attachment blocks", () => {
    const message = upserted(changes, "1792885341.564079");
    expect(message.content).toEqual(section("Attachment wrapping blocks"));
    expect(message.attachments).toEqual([
      {
        _tag: "ProviderBlocks",
        provider: "slack",
        payload: [
          {
            type: "section",
            block_id: "xhMvT",
            text: {
              type: "mrkdwn",
              text: "*Deploy finished* · billing-api v2.14",
              verbatim: false,
            },
          },
          {
            type: "context",
            block_id: "gcWvp",
            elements: [
              { type: "mrkdwn", text: "3m 12s · 12 commits", verbatim: false },
            ],
          },
        ],
        frame: { source: null, iconUrl: null, color: "#2EB67D" },
      },
    ]);
  });

  test("the classic bot_message with a legacy attachment becomes a Card", () => {
    const message = upserted(changes, "1792885341.416739");
    expect(message.author).toEqual({
      _tag: "App",
      appId: id("A0CBL4DE4FM"),
      botId: id("B0CBS5SQP50"),
      name: "Sentry",
      iconUrl: null,
      iconEmoji: ":warning:",
      memberId: null,
    });
    expect(message.content).toEqual({ blocks: [] });
    expect(message.attachments).toEqual([
      {
        _tag: "Card",
        title:
          "TypeError: Cannot read properties of undefined (reading 'plan')",
        titleUrl: "https://example.com/sentry/123",
        pretext: section("New issue in billing-api"),
        text: section("at resolvePlan (src/plans.ts:41)"),
        authorName: "billing-api · production",
        authorIconUrl:
          "https://api.slack.com/img/blocks/bkb_template_images/profile_1.png",
        fields: [
          { title: "Events", value: section("214"), short: true },
          { title: "Users", value: section("38"), short: true },
        ],
        imageUrl: null,
        thumbUrl: null,
        footer: "Sentry",
        footerIconUrl:
          "https://api.slack.com/img/blocks/bkb_template_images/profile_1.png",
        at: new Date("2026-10-24T16:00:00.000Z"),
        color: "#E03E2F",
      },
    ]);
  });

  test("a link unfurl attachment becomes an Unfurl", () => {
    expect(upserted(changes, "1792885339.019179").attachments).toEqual([
      {
        _tag: "Unfurl",
        url: "https://useautumn.com",
        title: "Autumn — Billing Infrastructure for AI Startups",
        text: "The drop-in billing layer for AI startups. Stop rebuilding usage limits, credit systems, and subscription logic.",
        imageUrl: "https://useautumn.com/images/og-image.png",
        thumbUrl: null,
        video: false,
        imageSize: { width: 1200, height: 630 },
        service: "Autumn",
        serviceIconUrl: "https://useautumn.com/apple-touch-icon.png",
      },
    ]);
  });

  test("channel_join with an inviter is a joined system message", () => {
    const message = upserted(changes, "1792851041.093159");
    expect(message.kind).toBe("system");
    expect(message.author).toEqual({
      _tag: "Member",
      memberId: id("U0CBQ8M13UN"),
    });
    expect(message.system).toEqual({
      _tag: "joined",
      memberId: id("U0CBQ8M13UN"),
      inviterId: id("U0CBNGCUAKY"),
    });
    expect(message.content).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "MemberMention", memberId: id("U0CBQ8M13UN") },
            { _tag: "Text", text: " has joined the channel" },
          ],
        },
      ],
    });
  });

  test("a thread root carries reply metadata and the bot edit", () => {
    const message = upserted(changes, "1792885338.650299");
    expect(message.thread).toEqual({
      rootId: id("1792885338.650299"),
      replyCount: 1,
      replyMemberIds: [id("U0CBQCDCYVC")],
      latestReplyAt: new Date(1_792_885_341_720),
      broadcast: false,
      locked: false,
    });
    expect(message.editedAt).toEqual(new Date("2026-10-24T23:42:21.000Z"));
    expect(message.kind).toBe("app");
  });
});

describe("messageChanges on hand-made messages", () => {
  test("a human rich_text root with reactions", () => {
    const all = mapOne(human.root);
    expect(all.map((change) => change._tag)).toEqual([
      "MessageUpserted",
      "ReactionsReplaced",
    ]);
    expect(upserted(all, "1792900000.000100").thread).toEqual({
      rootId: id("1792900000.000100"),
      replyCount: 2,
      replyMemberIds: [id("U0CBQ8M13UN"), id("U0CBM391DGD")],
      latestReplyAt: new Date(1_792_900_200_000),
      broadcast: false,
      locked: false,
    });
    expect(all[1]).toEqual({
      _tag: "ReactionsReplaced",
      conversationId: channel,
      messageId: id("1792900000.000100"),
      reactions: [
        { emoji: "thumbsup::skin-tone-2", memberIds: [id("U0CBQ8M13UN")] },
        { emoji: "eyes", memberIds: [id("U0CBM391DGD"), id("U0CBQ8M13UN")] },
      ],
    });
  });

  test("a Slack Connect reaction keeps the image Slack attaches to it", () => {
    const url = "https://emoji.slack-edge.com/T0PARTNER/autumn/b75a8fb6.png";
    const all = mapOne({
      ...human.root,
      reactions: [{ name: "autumn", users: ["U0CBQ8M13UN"], count: 1, url }],
    });
    expect(all.find((change) => change._tag === "ReactionsReplaced")).toEqual({
      _tag: "ReactionsReplaced",
      conversationId: channel,
      messageId: id("1792900000.000100"),
      reactions: [{ emoji: "autumn", memberIds: [id("U0CBQ8M13UN")], url }],
    });
  });

  test("a human reply keeps its edit and points at the root", () => {
    const message = upserted(mapOne(human.editedReply), "1792900100.000200");
    expect(message.editedAt).toEqual(new Date(1_792_900_150_000));
    expect(message.thread).toEqual({
      rootId: id("1792900000.000100"),
      replyCount: 0,
      replyMemberIds: [],
      latestReplyAt: null,
      broadcast: false,
      locked: false,
    });
  });

  test("thread_broadcast is a reply marked broadcast", () => {
    const message = upserted(mapOne(human.broadcast), "1792900200.000300");
    expect(message.kind).toBe("message");
    expect(message.thread?.broadcast).toBe(true);
    expect(message.thread?.rootId).toBe(id("1792900000.000100"));
  });

  test("a bot thread_broadcast without bot_profile takes its identity from its own root", () => {
    const profile = {
      id: "B0CEGE88VKQ",
      app_id: "A0CEF0ZJKQE",
      name: "The Riddler",
      icons: { image_72: "https://avatars.slack-edge.com/riddler_72.png" },
    };
    const broadcast = {
      type: "message",
      subtype: "thread_broadcast",
      ts: "1794854720.656559",
      thread_ts: "1794854720.567029",
      user: "U0CBM391DGD",
      bot_id: "B0CEGE88VKQ",
      app_id: "A0CEF0ZJKQE",
      text: "Blue/green swap completed",
      root: {
        ts: "1794854720.567029",
        user: "U0CBM391DGD",
        bot_id: "B0CEGE88VKQ",
        bot_profile: profile,
      },
    };
    const authorOf = (raw: unknown) =>
      upserted(mapOne(raw), broadcast.ts).author;
    expect(authorOf(broadcast)).toEqual({
      _tag: "App",
      appId: id("A0CEF0ZJKQE"),
      botId: id("B0CEGE88VKQ"),
      name: "The Riddler",
      iconUrl: "https://avatars.slack-edge.com/riddler_72.png",
      iconEmoji: null,
      memberId: id("U0CBM391DGD"),
    });
    expect(
      authorOf({
        ...broadcast,
        root: { ...broadcast.root, bot_profile: { ...profile, id: "B0OTHER" } },
      })
    ).toMatchObject({ name: "App", iconUrl: null });
  });

  test("file_share upserts each distinct file before the message", () => {
    const all = mapOne(human.fileShare);
    expect(all.slice(0, 5)).toEqual([
      {
        _tag: "FileUpserted",
        file: {
          id: id("F0CBFILE001"),
          name: "invoice.pdf",
          title: "Invoice 2041",
          mimeType: "application/pdf",
          fileType: "pdf",
          mode: "hosted",
          size: 48_211,
          imageSize: null,
          preview: null,
          durationMs: null,
          editedAt: null,
          access: "ok",
          deletedAt: null,
        },
        source: {
          url: "https://files.slack.com/files-pri/T0CB9435L4X-F0CBFILE001/invoice.pdf",
          thumbUrl: null,
        },
      },
      {
        _tag: "FileUpserted",
        file: {
          id: id("F0CBFILE002"),
          name: "F0CBFILE002",
          title: null,
          mimeType: null,
          fileType: null,
          mode: "hosted",
          size: null,
          imageSize: null,
          preview: null,
          durationMs: null,
          editedAt: null,
          access: "check",
          deletedAt: null,
        },
        source: { url: null, thumbUrl: null },
      },
      {
        _tag: "FileUpserted",
        file: {
          id: id("F0CBIMG003"),
          name: "Screenshot 2026-10-19.png",
          title: "Screenshot 2026-10-19.png",
          mimeType: "image/png",
          fileType: "png",
          mode: "hosted",
          size: 412_880,
          imageSize: { width: 1440, height: 900 },
          preview: null,
          durationMs: null,
          editedAt: null,
          access: "ok",
          deletedAt: null,
        },
        source: {
          url: "https://files.slack.com/files-pri/T0CB9435L4X-F0CBIMG003/screenshot.png",
          thumbUrl:
            "https://files.slack.com/files-tmb/T0CB9435L4X-F0CBIMG003/screenshot_480.png",
        },
      },
      {
        _tag: "FileUpserted",
        file: {
          id: id("F0CBGONE004"),
          name: "F0CBGONE004",
          title: null,
          mimeType: null,
          fileType: null,
          mode: "hosted",
          size: null,
          imageSize: null,
          preview: null,
          durationMs: null,
          editedAt: null,
          access: "ok",
          deletedAt: new Date(1_792_900_300_000),
        },
        source: { url: null, thumbUrl: null },
      },
      {
        _tag: "FileUpserted",
        file: {
          id: id("F0CBMYST005"),
          name: "board",
          title: null,
          mimeType: null,
          fileType: null,
          mode: "hosted",
          size: null,
          imageSize: null,
          preview: null,
          durationMs: null,
          editedAt: null,
          access: "ok",
          deletedAt: null,
        },
        source: { url: null, thumbUrl: null },
      },
    ]);
    expect(upserted(all, "1792900300.000400").fileIds).toEqual(
      [
        "F0CBFILE001",
        "F0CBFILE002",
        "F0CBIMG003",
        "F0CBGONE004",
        "F0CBMYST005",
      ].map(id)
    );
  });

  test("me_message is kind me with parsed mrkdwn", () => {
    const message = upserted(mapOne(human.me), "1792900400.000500");
    expect(message.kind).toBe("me");
    expect(message.content).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "is " },
            { _tag: "Text", text: "thinking", style: { italic: true } },
          ],
        },
      ],
    });
  });

  test("a message permalink unfurl becomes a MessageShare", () => {
    expect(
      upserted(mapOne(human.share), "1792900500.000600").attachments
    ).toEqual([
      {
        _tag: "MessageShare",
        conversationExternalId: id("C0CBU6N0XKK"),
        messageId: id("1792800000.000100"),
        preview: {
          authorName: "Maya",
          authorIconUrl: null,
          text: "Deck is <final> & ready",
        },
      },
    ]);
  });

  test("a shared reply keeps its blocks so it renders the way Slack does", () => {
    const blocks = [
      {
        type: "header",
        text: { type: "plain_text", text: "AI investigation" },
      },
      { type: "section", text: { type: "mrkdwn", text: "*Verdict:* Real" } },
    ];
    const [attachment] = upserted(
      mapOne({
        ...human.share,
        attachments: [
          {
            ...human.share.attachments[0],
            is_reply_unfurl: true,
            message_blocks: [
              {
                team: "T0CB9435L4X",
                channel: "C0CBU6N0XKK",
                ts: "1792800000.000100",
                message: { blocks },
              },
            ],
          },
        ],
      }),
      "1792900500.000600"
    ).attachments;
    expect(attachment).toMatchObject({
      _tag: "MessageShare",
      preview: { blocks, inThread: true },
    });
  });

  test("a shared message keeps its files inside the share and upserts them first", () => {
    const all = mapOne(human.privateShare);
    const file = all[0];
    expect(file?._tag).toBe("FileUpserted");
    expect(file?._tag === "FileUpserted" ? file.file.id : null).toBe(
      id("F0CBSHARE01")
    );
    const message = upserted(all, "1792900550.000650");
    expect(message.fileIds).toEqual([id("F0CBSHARE01")]);
    expect(message.attachments).toEqual([
      {
        _tag: "MessageShare",
        conversationExternalId: id("C0CBQDNEGDU"),
        messageId: id("1792800100.000200"),
        fileIds: [id("F0CBSHARE01")],
        preview: {
          authorName: "Parity Tester",
          authorIconUrl: null,
          text: "Messing around with this endpoint, seeing a 500",
        },
      },
    ]);
  });

  test("a rich_text block next to other blocks keeps its own text as content and every block in order", () => {
    const message = upserted(mapOne(human.mixedBlocks), "1792900600.000700");
    expect(message.content).toEqual({
      blocks: [
        { _tag: "Section", inlines: [{ _tag: "Text", text: "Weekly report" }] },
      ],
    });
    expect(message.attachments).toEqual([
      {
        _tag: "ProviderBlocks",
        provider: "slack",
        payload: human.mixedBlocks.blocks,
      },
    ]);
  });

  test("blocks without rich_text fall back to the mrkdwn text as content", () => {
    const message = upserted(
      mapOne({
        ...human.mixedBlocks,
        blocks: [{ type: "future_block", payload: { x: 1 } }],
      }),
      "1792900600.000700"
    );
    expect(message.content).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "Weekly", style: { bold: true } },
            { _tag: "Text", text: " report" },
          ],
        },
      ],
    });
  });

  test("unfurls keep a compact thumb, a video flag and attachment block frames", () => {
    const message = upserted(
      mapOne({
        type: "message",
        user: "U0CBNGCUAKY",
        ts: "1792900900.000100",
        text: "links",
        attachments: [
          {
            original_url: "https://docs.useautumn.com/pricing",
            title: "Pricing models",
            text: "Usage, credits, seats",
            thumb_url: "https://img/thumb.png",
            service_name: "Autumn Docs",
          },
          {
            original_url: "https://youtube.com/watch?v=1",
            title: "Usage pricing",
            thumb_url: "https://img/video.jpg",
            video_html: "<iframe></iframe>",
            service_name: "YouTube",
          },
          {
            color: "5E6AD2",
            service_name: "Linear",
            service_icon: "https://img/linear.png",
            blocks: [{ type: "divider" }],
          },
          {
            color: "danger",
            title: "Triggered",
            fields: [{ title: "Value", value: "*1,240* ms", short: false }],
            mrkdwn_in: ["fields"],
            thumb_url: "https://img/thumb.png",
            footer: "Datadog",
            footer_icon: "https://img/dd.png",
            ts: 1_792_900_900,
          },
        ],
      }),
      "1792900900.000100"
    );
    const [compact, video, frame, card] = message.attachments;
    expect(
      compact?._tag === "Unfurl" && [
        compact.imageUrl,
        compact.thumbUrl,
        compact.video,
      ]
    ).toEqual([null, "https://img/thumb.png", false]);
    expect(
      video?._tag === "Unfurl" && [video.imageUrl, video.thumbUrl, video.video]
    ).toEqual(["https://img/video.jpg", null, true]);
    expect(frame?._tag === "ProviderBlocks" && frame.frame).toEqual({
      source: "Linear",
      iconUrl: "https://img/linear.png",
      color: "#5E6AD2",
    });
    expect(
      card?._tag === "Card" && [
        card.fields,
        card.thumbUrl,
        card.footerIconUrl,
        card.at,
        card.color,
      ]
    ).toEqual([
      [
        {
          title: "Value",
          value: {
            blocks: [
              {
                _tag: "Section",
                inlines: [
                  { _tag: "Text", text: "1,240", style: { bold: true } },
                  { _tag: "Text", text: " ms" },
                ],
              },
            ],
          },
          short: false,
        },
      ],
      "https://img/thumb.png",
      "https://img/dd.png",
      new Date(1_792_900_900_000),
      "#E01E5A",
    ]);
  });

  test("a tombstone becomes a deleted system row", () => {
    const message = upserted(
      mapOne({
        type: "message",
        subtype: "tombstone",
        user: "USLACKBOT",
        ts: "1792900950.000100",
        text: "This message was deleted.",
        hidden: true,
      }),
      "1792900950.000100"
    );
    expect([message.kind, message.system]).toEqual([
      "system",
      { _tag: "tombstone" },
    ]);
  });

  test("legacy colors are normalised and a bare attachment shows its fallback", () => {
    const message = upserted(mapOne(human.legacyColors), "1792900800.000900");
    expect(message.author).toEqual({
      _tag: "App",
      appId: id("B0CBLEGACY"),
      botId: id("B0CBLEGACY"),
      name: "App",
      iconUrl: null,
      iconEmoji: null,
      memberId: null,
    });
    expect(
      message.attachments.map((attachment) =>
        attachment._tag === "Card"
          ? [attachment.color, attachment.title, attachment.text]
          : null
      )
    ).toEqual([
      ["#2EB67D", null, section("Build passed")],
      ["#439FE0", "Plain & simple", section("*not bold*")],
    ]);
  });

  test("Slack's no-preview placeholder attachment is dropped", () => {
    const message = upserted(
      mapOne({
        type: "message",
        ts: "1792900800.000901",
        text: "Connect your calendar",
        attachments: [{ id: 1, fallback: "[no preview available]" }],
      }),
      "1792900800.000901"
    );
    expect(message.attachments).toEqual([]);
  });

  test("a message without a ts maps to nothing", () => {
    expect(mapOne({ type: "message", ts: "", text: "x" })).toEqual([]);
    expect(mapOne({ type: "message", ts: "abc", text: "x" })).toEqual([]);
    expect(mapOne({ type: "message", ts: "1.5", text: "x" })).toHaveLength(2);
  });
});

describe("subtypes", () => {
  const read = (raw: unknown, ts: string): unknown => {
    const message = upserted(mapOne(raw), ts);
    return {
      kind: message.kind,
      system: message.system,
      restricted: message.restricted,
    };
  };

  test.each([
    [
      system.join,
      "1792901000.000100",
      { _tag: "joined", memberId: "U0CBQ8M13UN", inviterId: null },
    ],
    [
      system.groupJoinWithoutUser,
      "1792901000.000150",
      { _tag: "unknown", subtype: "group_join" },
    ],
    [
      system.leave,
      "1792901000.000200",
      { _tag: "left", memberId: "U0CBM391DGD" },
    ],
    [
      system.topic,
      "1792901000.000300",
      { _tag: "topic", topic: "Q4 & launch" },
    ],
    [
      system.purpose,
      "1792901000.000400",
      { _tag: "purpose", purpose: "Parity testing" },
    ],
    [
      system.rename,
      "1792901000.000500",
      { _tag: "renamed", oldName: "parity-old", name: "parity" },
    ],
    [system.archive, "1792901000.000600", { _tag: "archived" }],
    [system.unarchive, "1792901000.000650", { _tag: "unarchived" }],
    [
      system.toPrivate,
      "1792901000.000700",
      { _tag: "converted", to: "private" },
    ],
    [system.posting, "1792901000.000800", { _tag: "posting" }],
    [system.pinned, "1792901000.000900", { _tag: "pinned", messageId: null }],
    [
      system.huddle,
      "1792901001.000100",
      {
        _tag: "huddle",
        startedAt: new Date(1_792_901_001_000),
        endedAt: new Date(1_792_902_801_000),
        memberIds: ["U0CBNGCUAKY", "U0CBQ8M13UN"],
      },
    ],
    [
      system.liveHuddle,
      "1792901001.000200",
      {
        _tag: "huddle",
        startedAt: new Date(1_792_901_001_000),
        endedAt: null,
        memberIds: ["U0CBNGCUAKY"],
      },
    ],
    [
      system.unknown,
      "1792901002.000100",
      { _tag: "unknown", subtype: "reminder_add" },
    ],
  ])("%#: system event", (raw, ts, expected) => {
    expect(read(raw, ts)).toEqual({
      kind: "system",
      system: expected,
      restricted: null,
    });
  });

  test("an unknown subtype keeps its text as content so it still renders", () => {
    expect(
      upserted(mapOne(system.unknown), "1792901002.000100").content
    ).toEqual(
      section(
        "set up a reminder “stand-up” in this channel at 9AM every weekday."
      )
    );
  });

  test("ekm_access_denied is a restricted plain message", () => {
    expect(read(system.ekm, "1792901003.000100")).toEqual({
      kind: "message",
      system: null,
      restricted: "ekm",
    });
  });
});

describe("message authors", () => {
  test("a file a person shared through our app stays the person's message", () => {
    const message = upserted(
      mapOne({
        type: "message",
        ts: "1792900601.101979",
        user: "U0CBNGCUAKY",
        bot_id: "B0CBU883WQZ",
        app_id: "A0CBL4DE4FM",
        display_as_bot: false,
        upload: true,
        text: "step 12 proxy image check",
      }),
      "1792900601.101979"
    );
    expect(message.author).toEqual({
      _tag: "Member",
      memberId: id("U0CBNGCUAKY"),
    });
  });

  test("a bot post without display_as_bot is still the app", () => {
    const message = upserted(
      mapOne({
        type: "message",
        ts: "1792900229.574919",
        user: "U0CBQCDCYVC",
        bot_id: "B0CBU883WQZ",
        app_id: "A0CBL4DE4FM",
        text: "latency probe",
      }),
      "1792900229.574919"
    );
    expect(message.author._tag).toBe("App");
  });
});
