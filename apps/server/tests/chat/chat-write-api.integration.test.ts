import { expect } from "bun:test";
import { ProductActivity } from "@avazal/config/product-activity";
import { Database } from "@avazal/db/client";
import {
  chatMembership,
  chatMessage,
  chatMessageFile,
  chatReaction,
  chatThreadState,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { openedContent } from "../security/sealed-chat";
import { TEST_BOT_USER } from "../worker/worker-harness";
import {
  ChatApiHarness,
  ChatSandboxHarness,
  conversationNamed,
  signedInWithBoard,
} from "./chat-read-harness";
import {
  connectSlack,
  json,
  postAsOurApp,
  SLACK,
  uploadForm,
} from "./chat-write-harness";

const shipIt: RichText = {
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "Text", text: "Ship it ", style: { bold: true } },
        { _tag: "MemberMention", memberId: ExternalId.make(SLACK.bob) },
        { _tag: "Text", text: " " },
        { _tag: "Emoji", name: "rocket" },
      ],
    },
  ],
};

const storedRow = (conversationId: string, messageId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          conversationId: chatMessage.conversationId,
          externalId: chatMessage.externalId,
          workspaceId: chatMessage.workspaceId,
          content: chatMessage.content,
          threadRootId: chatMessage.threadRootId,
          isBroadcast: chatMessage.isBroadcast,
          isPinned: chatMessage.isPinned,
          edited: chatMessage.editedAt,
          deleted: chatMessage.deletedAt,
        })
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.conversationId, conversationId),
            eq(chatMessage.externalId, messageId)
          )
        )
    );
    if (row === undefined) {
      return;
    }
    const text = plainText(yield* openedContent(row));
    expect(text === "" || !Buffer.from(row.content).includes(text)).toBe(true);
    return {
      plainText: text,
      threadRootId: row.threadRootId,
      isBroadcast: row.isBroadcast,
      isPinned: row.isPinned,
      edited: row.edited,
      deleted: row.deleted,
    };
  });

const section = (text: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
});

const messageIdOf = (conversationId: string, text: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          conversationId: chatMessage.conversationId,
          externalId: chatMessage.externalId,
          workspaceId: chatMessage.workspaceId,
          content: chatMessage.content,
        })
        .from(chatMessage)
        .where(eq(chatMessage.conversationId, conversationId))
    );
    for (const row of rows) {
      if (plainText(yield* openedContent(row)) === text) {
        return row.externalId;
      }
    }
    return yield* Effect.dieMessage(`no message "${text}"`);
  });

it.live(ChatApiHarness, 180_000)("chat write api", (it) => {
  it.effect("counts only Workspace sends confirmed by the provider", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const events: string[] = [];
      const { call, conversationOf } = yield* connectSlack(
        "analytics-send"
      ).pipe(
        Effect.provideService(ProductActivity, {
          track: (action) =>
            Effect.asVoid(Effect.sync(() => events.push(action))),
        })
      );
      const general = conversationOf(SLACK.general);
      const send = () =>
        call(`/v1/chat/conversations/${general}/messages`, {
          ...json("POST", { content: shipIt }),
          headers: { origin: SITE_ORIGIN, "sec-fetch-site": "same-origin" },
        });
      yield* fake.refuseNext("chat.postMessage", "restricted_action");
      expect((yield* send()).status).toBe(422);
      expect(events).toEqual([]);
      expect((yield* send()).status).toBe(201);
      expect(events).toEqual(["workspace_sent"]);
    }).pipe(Effect.scoped)
  );

  it.effect("send posts rich text to Slack and stores the message", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, conversationOf, memberId } =
        yield* connectSlack("chat-send");
      const general = conversationOf(SLACK.general);
      const response = yield* call(
        `/v1/chat/conversations/${general}/messages`,
        { method: "POST", body: JSON.stringify({ content: shipIt }) }
      );
      expect(response.status).toBe(201);
      const sent = yield* fake.message(SLACK.general, response.body.id);
      expect({
        text: sent?.text,
        blocks: sent?.blocks,
        user: sent?.user,
      }).toEqual({
        text: "Ship it <@U0BOB> :rocket:",
        blocks: [
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [
                  { type: "text", text: "Ship it ", style: { bold: true } },
                  { type: "user", user_id: "U0BOB" },
                  { type: "text", text: " " },
                  { type: "emoji", name: "rocket" },
                ],
              },
            ],
          },
        ],
        user: memberId,
      });
      expect({
        author: response.body.author,
        content: response.body.content,
        pinned: response.body.pinned,
      }).toEqual({
        author: { _tag: "Member", memberId },
        content: shipIt,
        pinned: false,
      });
      expect(yield* storedRow(general, response.body.id)).toEqual({
        plainText: "Ship it  :rocket:",
        threadRootId: null,
        isBroadcast: false,
        isPinned: false,
        edited: null,
        deleted: null,
      });
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a reply goes into the thread; a broadcast reply also shows in the channel",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, conversationOf } = yield* connectSlack("chat-reply");
        const general = conversationOf(SLACK.general);
        const rootId = yield* messageIdOf(
          general,
          "Launch checklist is in the doc"
        );
        const reply = yield* call(
          `/v1/chat/conversations/${general}/messages`,
          json("POST", {
            content: section("Reply in thread"),
            threadRootId: rootId,
          })
        );
        const broadcast = yield* call(
          `/v1/chat/conversations/${general}/messages`,
          json("POST", {
            content: section("Also in the channel"),
            threadRootId: rootId,
            broadcast: true,
          })
        );
        expect([reply.status, broadcast.status]).toEqual([201, 201]);
        const [sentReply, sentBroadcast] = [
          yield* fake.message(SLACK.general, reply.body.id),
          yield* fake.message(SLACK.general, broadcast.body.id),
        ];
        expect([
          [sentReply?.thread_ts, sentReply?.subtype],
          [sentBroadcast?.thread_ts, sentBroadcast?.subtype],
        ]).toEqual([
          [rootId, undefined],
          [rootId, "thread_broadcast"],
        ]);
        expect([
          yield* storedRow(general, reply.body.id),
          yield* storedRow(general, broadcast.body.id),
        ]).toEqual([
          {
            plainText: "Reply in thread",
            threadRootId: rootId,
            isBroadcast: false,
            isPinned: false,
            edited: null,
            deleted: null,
          },
          {
            plainText: "Also in the channel",
            threadRootId: rootId,
            isBroadcast: true,
            isPinned: false,
            edited: null,
            deleted: null,
          },
        ]);
        expect(reply.body.thread).toMatchObject({ rootId, broadcast: false });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a message sent through the member's Slack session is read back from Slack and stored",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, conversationOf, memberId } =
          yield* connectSlack("chat-record-sent");
        const general = conversationOf(SLACK.general);
        const sent = yield* fake.post({
          channel: SLACK.general,
          user: memberId,
          text: "<@U0BOB> from my session",
        });
        const recorded = yield* call(
          `/v1/chat/conversations/${general}/messages/sent`,
          json("POST", { message: sent.message })
        );
        expect([
          recorded.status,
          recorded.body.id,
          recorded.body.author,
        ]).toEqual([201, sent.ts, { _tag: "Member", memberId }]);
        expect((yield* storedRow(general, sent.ts))?.threadRootId).toBeNull();

        const reply = yield* fake.reply({
          channel: SLACK.general,
          user: memberId,
          text: "in the thread",
          threadTs: sent.ts,
        });
        const threaded = yield* call(
          `/v1/chat/conversations/${general}/messages/sent`,
          json("POST", { message: reply.message })
        );
        expect([threaded.status, threaded.body.id]).toEqual([201, reply.ts]);
        expect((yield* storedRow(general, reply.ts))?.threadRootId).toBe(
          sent.ts
        );

        const bobs = yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text: "not yours",
        });
        const foreign = yield* call(
          `/v1/chat/conversations/${general}/messages/sent`,
          json("POST", { message: bobs.message })
        );
        expect([foreign.status, foreign.body]).toEqual([
          422,
          { _tag: "ChatRejected", reason: "That message wasn't sent by you" },
        ]);

        const future = yield* call(
          `/v1/chat/conversations/${general}/messages/sent`,
          json("POST", {
            message: { ...sent.message, ts: "9999999999.000100" },
          })
        );
        expect(future.status).toBe(422);
        const garbage = yield* call(
          `/v1/chat/conversations/${general}/messages/sent`,
          json("POST", { message: { hello: "world" } })
        );
        expect(garbage.status).toBe(422);
      }).pipe(Effect.scoped)
  );

  it.effect("an uploaded file is shared when a message sends with it", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const db = yield* Database;
      const { call, session, workspaceId, conversationOf } =
        yield* connectSlack("chat-files");
      const general = conversationOf(SLACK.general);
      const form = new FormData();
      form.set(
        "file",
        new File(["hello"], "notes.txt", { type: "text/plain" })
      );
      form.set("title", "Call notes");
      const uploaded = yield* uploadForm(session, workspaceId, form);
      expect(uploaded.status).toBe(201);
      expect({ ...uploaded.body, fileId: "F" }).toEqual({
        fileId: "F",
        name: "notes.txt",
        mimeType: "text/plain",
        size: 5,
      });
      const beforeSend = yield* fake.file(uploaded.body.fileId);
      expect(beforeSend?.shares.size).toBe(0);
      const sent = yield* call(
        `/v1/chat/conversations/${general}/messages`,
        json("POST", {
          content: section("Notes attached"),
          fileIds: [uploaded.body.fileId],
        })
      );
      expect(sent.status).toBe(201);
      const file = yield* fake.file(uploaded.body.fileId);
      expect([file?.title, [...(file?.shares.entries() ?? [])]]).toEqual([
        "Call notes",
        [[SLACK.general, [{ ts: sent.body.id }]]],
      ]);
      expect(
        sent.body.files.map(
          (entry: {
            id: string;
            name: string;
            title: string;
            size: number;
            mode: string;
          }) => [entry.id, entry.name, entry.title, entry.size, entry.mode]
        )
      ).toEqual([
        [uploaded.body.fileId, "notes.txt", "Call notes", 5, "hosted"],
      ]);
      expect(sent.body.content).toEqual(section("Notes attached"));
      const links = yield* Effect.promise(() =>
        db
          .select({ fileId: chatMessageFile.fileExternalId })
          .from(chatMessageFile)
          .where(
            and(
              eq(chatMessageFile.conversationId, general),
              eq(chatMessageFile.messageId, sent.body.id)
            )
          )
      );
      expect(links).toEqual([{ fileId: uploaded.body.fileId }]);
    }).pipe(Effect.scoped)
  );

  it.effect("a snippet uploads with its type and sends as a snippet", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, session, workspaceId, conversationOf } =
        yield* connectSlack("chat-snippet");
      const general = conversationOf(SLACK.general);
      const form = new FormData();
      form.set(
        "file",
        new File(["const answer = 42;"], "answer.js", { type: "text/plain" })
      );
      form.set("snippetType", "javascript");
      const uploaded = yield* uploadForm(session, workspaceId, form);
      const sent = yield* call(
        `/v1/chat/conversations/${general}/messages`,
        json("POST", {
          content: { blocks: [] },
          fileIds: [uploaded.body.fileId],
        })
      );
      expect(sent.status).toBe(201);
      expect((yield* fake.file(uploaded.body.fileId))?.snippetType).toBe(
        "javascript"
      );
      expect(
        sent.body.files.map((entry: { mode: string; size: number }) => [
          entry.mode,
          entry.size,
        ])
      ).toEqual([["snippet", 18]]);
    }).pipe(Effect.scoped)
  );

  it.effect("schedule, list and cancel a scheduled message", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, workspaceId, conversationOf } =
        yield* connectSlack("chat-schedule");
      const general = conversationOf(SLACK.general);
      const sendAt = new Date(Math.ceil(Date.now() / 1000) * 1000 + 3_600_000);
      const scheduled = yield* call(
        `/v1/chat/conversations/${general}/scheduled`,
        json("POST", {
          content: section("Standup moved to 10"),
          sendAt: sendAt.toISOString(),
        })
      );
      expect(scheduled.status).toBe(201);
      expect({ ...scheduled.body, id: "Q" }).toEqual({
        id: "Q",
        conversationId: general,
        threadRootId: null,
        sendAt: sendAt.toISOString(),
        content: section("Standup moved to 10"),
      });
      const listed = yield* call(
        `/v1/chat/workspaces/${workspaceId}/scheduled`
      );
      expect(listed.body).toEqual([scheduled.body]);
      expect(
        (yield* fake.scheduled()).map((entry) => [
          entry.id,
          entry.text,
          entry.postAt,
        ])
      ).toEqual([
        [scheduled.body.id, "Standup moved to 10", sendAt.getTime() / 1000],
      ]);
      const cancelled = yield* call(
        `/v1/chat/conversations/${general}/scheduled/${scheduled.body.id}`,
        json("DELETE")
      );
      expect(cancelled.status).toBe(204);
      expect(yield* fake.scheduled()).toEqual([]);
      expect(
        (yield* call(`/v1/chat/workspaces/${workspaceId}/scheduled`)).body
      ).toEqual([]);
    }).pipe(Effect.scoped)
  );

  it.effect("edit and delete work on your own messages only", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, conversationOf } = yield* connectSlack("chat-edit");
      const general = conversationOf(SLACK.general);
      const sent = yield* call(
        `/v1/chat/conversations/${general}/messages`,
        json("POST", { content: section("Typo hree") })
      );
      const path = `/v1/chat/conversations/${general}/messages/${sent.body.id}`;
      const edited = yield* call(
        path,
        json("PATCH", { content: section("Typo here") })
      );
      expect(edited.status).toBe(200);
      expect([edited.body.content, edited.body.editedAt === null]).toEqual([
        section("Typo here"),
        false,
      ]);
      const inSlack = yield* fake.message(SLACK.general, sent.body.id);
      expect([inSlack?.text, inSlack?.edited === undefined]).toEqual([
        "Typo here",
        false,
      ]);
      const bobs = yield* messageIdOf(general, "On my way");
      const foreign = yield* call(
        `/v1/chat/conversations/${general}/messages/${bobs}`,
        json("PATCH", { content: section("Hijacked") })
      );
      const foreignDelete = yield* call(
        `/v1/chat/conversations/${general}/messages/${bobs}`,
        json("DELETE")
      );
      expect([foreign.status, foreign.body, foreignDelete.body]).toEqual([
        422,
        { _tag: "ChatRejected", reason: "You can only edit your own messages" },
        {
          _tag: "ChatRejected",
          reason: "You can only delete your own messages",
        },
      ]);
      expect((yield* fake.message(SLACK.general, bobs))?.text).toBe(
        "On my way"
      );
      const removed = yield* call(path, json("DELETE"));
      expect(removed.status).toBe(204);
      expect(yield* fake.message(SLACK.general, sent.body.id)).toBeUndefined();
      const row = yield* storedRow(general, sent.body.id);
      expect([row?.plainText, row?.deleted === null]).toEqual(["", false]);
    }).pipe(Effect.scoped)
  );

  it.effect("react and unreact, pin and unpin, copy a link", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const db = yield* Database;
      const { call, conversationOf, memberId } =
        yield* connectSlack("chat-react");
      const general = conversationOf(SLACK.general);
      const sent = yield* call(
        `/v1/chat/conversations/${general}/messages`,
        json("POST", { content: section("React to me") })
      );
      const path = `/v1/chat/conversations/${general}/messages/${sent.body.id}`;
      const reactions = () =>
        Effect.promise(() =>
          db
            .select({
              emoji: chatReaction.emoji,
              memberId: chatReaction.memberExternalId,
            })
            .from(chatReaction)
            .where(
              and(
                eq(chatReaction.conversationId, general),
                eq(chatReaction.messageId, sent.body.id)
              )
            )
        );
      expect((yield* call(`${path}/reactions/eyes`, json("PUT"))).status).toBe(
        204
      );
      expect((yield* call(`${path}/reactions/eyes`, json("PUT"))).status).toBe(
        204
      );
      expect([
        (yield* fake.message(SLACK.general, sent.body.id))?.reactions,
        yield* reactions(),
      ]).toEqual([
        [{ name: "eyes", users: [memberId], count: 1 }],
        [{ emoji: "eyes", memberId }],
      ]);
      expect(
        (yield* call(`${path}/reactions/eyes`, json("DELETE"))).status
      ).toBe(204);
      expect([
        (yield* fake.message(SLACK.general, sent.body.id))?.reactions,
        yield* reactions(),
      ]).toEqual([undefined, []]);

      expect((yield* call(`${path}/pin`, json("PUT"))).status).toBe(204);
      const pinned = [
        (yield* fake.message(SLACK.general, sent.body.id))?.pinned_to,
        (yield* storedRow(general, sent.body.id))?.isPinned,
      ];
      expect((yield* call(`${path}/pin`, json("DELETE"))).status).toBe(204);
      expect([
        pinned,
        [
          (yield* fake.message(SLACK.general, sent.body.id))?.pinned_to,
          (yield* storedRow(general, sent.body.id))?.isPinned,
        ],
      ]).toEqual([
        [[SLACK.general], true],
        [undefined, false],
      ]);

      const link = yield* call(`${path}/link`);
      expect(link).toEqual({
        status: 200,
        body: {
          url: `https://fake-workspace.slack.com/archives/${SLACK.general}/p${sent.body.id.replace(".", "")}`,
        },
      });
    }).pipe(Effect.scoped)
  );

  it.effect(
    "forward posts the permalink and a note to another conversation",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const {
          call,
          conversationOf,
          dm: dmId,
        } = yield* connectSlack("chat-forward");
        const general = conversationOf(SLACK.general);
        const dm = conversationOf(dmId);
        const source = yield* messageIdOf(general, "On my way");
        const forwarded = yield* call(
          `/v1/chat/conversations/${general}/messages/${source}/forward`,
          json("POST", { conversationId: dm, note: section("FYI") })
        );
        expect(forwarded.status).toBe(201);
        const link = `https://fake-workspace.slack.com/archives/${SLACK.general}/p${source.replace(".", "")}`;
        expect([forwarded.body.conversationId, forwarded.body.content]).toEqual(
          [
            dm,
            {
              blocks: [
                {
                  _tag: "Section",
                  inlines: [
                    { _tag: "Text", text: "FYI" },
                    { _tag: "Text", text: "\n" },
                    { _tag: "Link", url: link },
                  ],
                },
              ],
            },
          ]
        );
        expect((yield* fake.message(dmId, forwarded.body.id))?.text).toBe(
          `FYI\n<${link}>`
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "Slack actions refuse unsupported business execution without rewriting cards",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.addUser({
          id: TEST_BOT_USER,
          name: "autumn",
          realName: "Autumn Billing",
          isBot: true,
        });
        yield* fake.join({ channel: SLACK.general, user: TEST_BOT_USER });
        const approval = [
          {
            type: "section",
            text: { type: "mrkdwn", text: "*Refund request*" },
          },
          {
            type: "actions",
            block_id: "refund",
            elements: [
              {
                type: "button",
                text: { type: "plain_text", text: "Approve refund" },
                action_id: "approve",
                value: "refund",
              },
            ],
          },
        ];
        const posted = yield* postAsOurApp(SLACK.general, approval);
        const { call, conversationOf, refresh } =
          yield* connectSlack("chat-action");
        const general = conversationOf(SLACK.general);
        yield* refresh(SLACK.general);
        const act = (messageId: string, actionId: string) =>
          call(
            `/v1/chat/conversations/${general}/messages/${messageId}/actions`,
            json("POST", { actionId, blockId: "refund", value: "refund" })
          );
        const before = yield* fake.message(SLACK.general, posted.ts);
        const response = yield* act(posted.ts, "approve");
        expect(response.status).toBe(422);
        expect(response.body).toEqual({
          _tag: "ChatRejected",
          reason: "Open this action in Slack to continue",
        });
        expect(yield* fake.message(SLACK.general, posted.ts)).toEqual(before);
        const page = yield* call(`/v1/chat/conversations/${general}/messages`);
        const stored = page.body.messages.find(
          (message: { id: string }) => message.id === posted.ts
        );
        expect(stored.attachments).toEqual([
          { _tag: "ProviderBlocks", provider: "slack", payload: approval },
        ]);
        const bobs = yield* messageIdOf(general, "On my way");
        expect((yield* act(bobs, "approve")).body).toEqual({
          _tag: "ChatRejected",
          reason: "Only Avazal's own app acts here",
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "read and unread move the cursor here and in Slack; thread reads stay local",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const db = yield* Database;
        const { call, conversationOf, memberId } =
          yield* connectSlack("chat-read");
        const general = conversationOf(SLACK.general);
        const first = yield* messageIdOf(
          general,
          "Morning all! Standup in 10."
        );
        const root = yield* messageIdOf(
          general,
          "Launch checklist is in the doc"
        );
        const cursor = () =>
          Effect.promise(async () => {
            const [membership] = await db
              .select({ messageId: chatMembership.lastReadMessageId })
              .from(chatMembership)
              .where(eq(chatMembership.conversationId, general));
            return membership?.messageId;
          });
        const slackCursor = () =>
          Effect.promise(async () => {
            const response = await fetch(
              `${fake.apiUrl}/conversations.info?channel=${SLACK.general}`,
              { headers: { authorization: `Bearer ${memberToken}` } }
            );
            const body: { channel: { last_read?: string } } =
              await response.json();
            return body.channel.last_read;
          });
        const memberToken = yield* fake.grantToken(memberId);
        const read = (body: Record<string, unknown>) =>
          call(
            "/v1/realtime/read",
            json("POST", { conversationId: general, ...body })
          );
        expect((yield* read({ messageId: root })).status).toBe(204);
        const afterRead = [yield* cursor(), yield* slackCursor()];
        expect((yield* read({ messageId: first, unread: true })).status).toBe(
          204
        );
        const afterUnread = [yield* cursor(), yield* slackCursor()];
        const reply = (yield* call(
          `/v1/chat/conversations/${general}/messages`,
          json("POST", { content: section("Thread reply"), threadRootId: root })
        )).body.id;
        expect(
          (yield* read({ messageId: reply, threadRootId: root })).status
        ).toBe(204);
        expect(
          (yield* read({ messageId: reply, threadRootId: first })).status
        ).toBe(404);
        expect(
          (yield* read({ messageId: first, threadRootId: root, unread: true }))
            .status
        ).toBe(404);
        const thread = yield* Effect.promise(() =>
          db
            .select({
              root: chatThreadState.rootMessageId,
              lastRead: chatThreadState.lastReadMessageId,
            })
            .from(chatThreadState)
            .where(eq(chatThreadState.conversationId, general))
        );
        expect([afterRead, afterUnread, thread, yield* slackCursor()]).toEqual([
          [root, root],
          [first, first],
          [{ root, lastRead: reply }],
          first,
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "Slack refusals surface as rejections and strangers get not found",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, conversationOf } = yield* connectSlack("chat-refused");
        const general = conversationOf(SLACK.general);
        yield* fake.refuseNext("chat.postMessage", "restricted_action");
        const refused = yield* call(
          `/v1/chat/conversations/${general}/messages`,
          json("POST", { content: section("Not allowed") })
        );
        expect(refused).toEqual({
          status: 422,
          body: {
            _tag: "ChatRejected",
            code: "restricted_action",
            reason: "Your Slack workspace doesn't allow this",
          },
        });
        const stranger = yield* connectSlack("chat-stranger");
        const foreign = yield* stranger.call(
          `/v1/chat/conversations/${general}/messages`,
          json("POST", { content: section("Let me in") })
        );
        const foreignRead = yield* stranger.call(
          "/v1/realtime/read",
          json("POST", { conversationId: general, messageId: "1.000001" })
        );
        expect([foreign.status, foreignRead.status]).toEqual([404, 404]);
        const heartbeat = yield* call(
          "/v1/realtime/heartbeat",
          json("POST", { workspaceIds: [], watching: [] })
        );
        const typing = yield* call(
          "/v1/realtime/typing",
          json("POST", { conversationId: general })
        );
        expect([heartbeat.status, heartbeat.body, typing.status]).toEqual([
          200,
          { workspaces: [] },
          204,
        ]);
      }).pipe(Effect.scoped)
  );
});

it.live(ChatSandboxHarness, 120_000)(
  "chat writes on the sandbox board",
  (it) => {
    it.effect(
      "send, react, pin, edit and our app's approval all apply locally",
      () =>
        Effect.gen(function* () {
          const { call, workspaceId } =
            yield* signedInWithBoard("chat-sandbox");
          const design = yield* conversationNamed(call, workspaceId, "design");
          const billing = yield* conversationNamed(
            call,
            workspaceId,
            "billing-approvals"
          );
          const sent = yield* call(
            `/v1/chat/conversations/${design}/messages`,
            json("POST", { content: section("From the sandbox") })
          );
          const path = `/v1/chat/conversations/${design}/messages/${sent.body.id}`;
          const statuses = [
            sent.status,
            (yield* call(`${path}/reactions/eyes`, json("PUT"))).status,
            (yield* call(`${path}/pin`, json("PUT"))).status,
            (yield* call(path, json("PATCH", { content: section("Edited") })))
              .status,
          ];
          const refund = yield* messageIdOf(
            billing,
            "Refund request: Northwind Ltd, $1,200.00"
          );
          const approved = yield* call(
            `/v1/chat/conversations/${billing}/messages/${refund}/actions`,
            json("POST", {
              actionId: "approve",
              blockId: null,
              value: "refund",
            })
          );
          const page = yield* call(`/v1/chat/conversations/${design}/messages`);
          const mine = page.body.messages.find(
            (message: { id: string }) => message.id === sent.body.id
          );
          const approvals = yield* call(
            `/v1/chat/conversations/${billing}/messages`
          );
          const resolved = approvals.body.messages.find(
            (message: { id: string }) => message.id === refund
          );
          expect({
            statuses: [...statuses, approved.status],
            content: mine.content,
            pinned: mine.pinned,
            reactions: mine.reactions,
            author: mine.author,
            approval: [resolved.content, resolved.author.appId],
          }).toEqual({
            statuses: [201, 204, 204, 200, 204],
            content: section("Edited"),
            pinned: true,
            reactions: [{ emoji: "eyes", count: 1, memberIds: ["U0CHARLIE"] }],
            author: { _tag: "Member", memberId: "U0CHARLIE" },
            approval: [section("Refund approved"), "A0AUTUMNBILL"],
          });
        }).pipe(Effect.scoped)
    );
  }
);
