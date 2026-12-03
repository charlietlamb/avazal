import { expect } from "bun:test";
import { decodeNoticeCursor } from "@avazal/chat/domain/notices/notice-cursor";
import { ingestPayloads } from "@avazal/chat-sync/repositories/ingest-payload";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import {
  decodeNoticeFrame,
  isRetraction,
  type Notice,
} from "@avazal/schema/chat/notices/notice";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, json, SLACK } from "../chat-write-harness";
import { openStream } from "./chat-stream";

const GROUP = "G0NOTICEPREFS";

it.live(ChatApiHarness, 60_000)("Slack notification preferences", (it) => {
  it.effect(
    "the notice stream retains imported preferences across missing and partial snapshots",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        const payloads = yield* ingestPayloads;
        yield* fake.addConversation({
          id: GROUP,
          kind: "mpim",
          members: ["U0NOTICEPREFS", SLACK.bob, SLACK.alice],
        });
        const { call, session, workspaceId, memberId, dm } =
          yield* connectSlack("notice-prefs");
        const sidebarImport = `/v1/chat/workspaces/${workspaceId}/sidebar-import`;
        const imported = yield* call(
          sidebarImport,
          json("PUT", {
            memberId,
            lastUpdated: 1,
            sections: [],
            notifications: {
              notifyAbout: "all",
              desktopPush: false,
              groupDmNotifyAbout: "mentions",
              channels: [{ conversationId: SLACK.general, desktopPush: false }],
            },
          })
        );
        expect(imported.status).toBe(200);
        const partial = yield* call(
          sidebarImport,
          json("PUT", { memberId, lastUpdated: 2, sections: [] })
        );
        expect(partial.status).toBe(200);
        const updatedPush = yield* call(
          sidebarImport,
          json("PUT", {
            memberId,
            lastUpdated: 3,
            sections: [],
            notifications: { desktopPush: true },
          })
        );
        expect(updatedPush.status).toBe(200);

        const stream = yield* openStream(
          "/v1/notices/events",
          session.jar.header()
        );
        expect(stream.status).toBe(200);
        expect(stream.contentType).toBe("text/event-stream");
        const next = stream.next.pipe(Effect.timeout("5 seconds"));
        expect(yield* next).toBe(": connected\nretry: 3000");
        const [initialId, initialEvent] = (yield* next).split("\n");
        expect(initialEvent).toBe("event: cursor");
        const initial = Option.getOrThrow(
          decodeNoticeCursor(initialId?.slice(4))
        );
        const after = initial.seqs[workspaceId] ?? 0;

        yield* fake.setAutoEvents(false);
        const messages = [
          [SLACK.general, "channel post"],
          [GROUP, "ordinary group DM"],
          [
            GROUP,
            `<@${memberId}> group mention`,
            [
              {
                type: "rich_text",
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [
                      { type: "user", user_id: memberId },
                      { type: "text", text: " group mention" },
                    ],
                  },
                ],
              },
            ],
          ],
          [dm, "ordinary one-to-one DM"],
        ] as const;
        for (const [index, [channel, text, blocks]] of messages.entries()) {
          const posted = yield* fake.post({
            channel,
            text,
            blocks,
            user: SLACK.bob,
          });
          const deliveryId = `Ev0NOTICEPREFS${index}`;
          const sealedPayload = yield* payloads.seal(
            { workspaceId, deliveryId },
            JSON.stringify(posted.envelope)
          );
          yield* sync.handle({
            _tag: "ChatIngest",
            workspaceId,
            provider: "slack",
            deliveryId,
            sealedPayload,
          });
        }

        const feed = yield* call(
          `/v1/chat/events/list?workspaceId=${workspaceId}&after=${after}`
        );
        expect(feed.status).toBe(200);
        const events: readonly {
          readonly seq: number;
          readonly event: { readonly _tag: string };
        }[] = feed.body.events;
        const upserts = events.filter(
          ({ event }) => event._tag === "message.upserted"
        );
        expect(upserts).toHaveLength(messages.length);
        const last = upserts.at(-1)?.seq ?? after;
        const notices: Notice[] = [];
        for (;;) {
          const [id, event, data] = (yield* next).split("\n");
          if (event === "event: notice") {
            const notice = Option.getOrThrow(decodeNoticeFrame(data?.slice(6)));
            if (isRetraction(notice)) {
              return yield* Effect.dieMessage("unexpected notice retraction");
            }
            notices.push(notice);
          } else {
            expect(event).toBe("event: cursor");
          }
          const cursor = Option.getOrThrow(decodeNoticeCursor(id?.slice(4)));
          if ((cursor.seqs[workspaceId] ?? 0) >= last) {
            break;
          }
        }
        expect(notices).toMatchObject([
          {
            body: "channel post",
            reason: "message",
            delivery: "inApp",
            inApp: true,
          },
          {
            body: expect.stringContaining("group mention"),
            reason: "mention",
            delivery: "native",
          },
          { body: "ordinary one-to-one DM", reason: "dm", delivery: "native" },
        ]);
      }).pipe(Effect.scoped)
  );
});
