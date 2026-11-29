import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { aliceToken, call, run } from "./support";

describe("SlackFake surfaces", () => {
  test("bookmarks add, edit, list and remove", () =>
    run(
      Effect.gen(function* () {
        const token = yield* aliceToken;
        const added = yield* call(
          "bookmarks.add",
          {
            channel_id: "C0GENERAL",
            type: "link",
            title: "Docs",
            link: "https://docs.example",
          },
          token
        );
        const id: string = added.body.bookmark.id;
        yield* call(
          "bookmarks.edit",
          { channel_id: "C0GENERAL", bookmark_id: id, title: "Team docs" },
          token
        );
        const listed = yield* call(
          "bookmarks.list",
          { channel_id: "C0GENERAL" },
          token
        );
        expect(
          listed.body.bookmarks.map(
            (bookmark: { title: string; link: string }) => [
              bookmark.title,
              bookmark.link,
            ]
          )
        ).toEqual([["Team docs", "https://docs.example"]]);
        yield* call(
          "bookmarks.remove",
          { channel_id: "C0GENERAL", bookmark_id: id },
          token
        );
        const fake = yield* SlackFake;
        expect(yield* fake.surfaces.bookmarks("C0GENERAL")).toEqual([]);
      })
    ));

  test("canvases download as HTML and lists refuse on a free plan", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        const canvasId = yield* fake.surfaces.addCanvas({
          title: "Plan",
          html: "<h1>Plan</h1>",
          user: "U0ALICE",
        });
        const info = yield* call("files.info", { file: canvasId }, token);
        const html = yield* Effect.promise(() =>
          fetch(info.body.file.url_private_download, {
            headers: { authorization: `Bearer ${token}` },
          }).then(async (response) => [
            response.headers.get("content-type"),
            await response.text(),
          ])
        );
        expect([info.body.file.mode, html]).toEqual([
          "canvas",
          ["text/html", "<h1>Plan</h1>"],
        ]);

        const list = yield* fake.surfaces.addList({
          title: "Tracker",
          user: "U0ALICE",
          schema: [{ id: "Col0", name: "Item", type: "text" }],
          items: [{ fields: { Col0: { text: "First" } } }],
        });
        yield* call(
          "slackLists.items.update",
          {
            list_id: list.id,
            cells: JSON.stringify([
              {
                row_id: list.itemIds[0],
                column_id: "Col0",
                rich_text: [{ type: "rich_text", elements: [{ text: "Hi" }] }],
              },
            ]),
          },
          token
        );
        const items = yield* call(
          "slackLists.items.list",
          { list_id: list.id },
          token
        );
        expect(items.body.items[0].fields[0].text).toBe("Hi");
        yield* fake.surfaces.setListsAllowed(false);
        const refused = yield* call(
          "slackLists.items.list",
          { list_id: list.id },
          token
        );
        expect(refused.body).toEqual({ ok: false, error: "not_allowed" });
      })
    ));

  test("reading a section's Qpc thread with a snippet starts that section's comment thread", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* fake.grantToken("U0ALICE", ["canvases:read"]);
        const canvasId = yield* fake.surfaces.addCanvas({
          title: "Plan",
          html: "<h1>Plan</h1><p>Ship the pilot.</p>",
          markdown: "Ship the pilot.",
          user: "U0ALICE",
        });
        const channel = `C${canvasId.slice(1)}`;
        const lookup = yield* call(
          "canvases.sections.lookup",
          {
            canvas_id: canvasId,
            criteria: JSON.stringify({ contains_text: "Ship the pilot." }),
          },
          token
        );
        const [section] = lookup.body.sections;
        const start = () =>
          call(
            "conversations.replies",
            {
              channel,
              ts: `Qpc:${section.id.replace("temp:", "t:")}`,
              content_snippet: JSON.stringify({ mrkdwn: "Ship the pilot." }),
            },
            token
          );
        const root = (yield* start()).body.messages[0];
        expect(root).toEqual(
          expect.objectContaining({
            subtype: "document_comment_root",
            text: "Ship the pilot.",
          })
        );
        yield* call(
          "chat.postMessage",
          { channel, thread_ts: root.ts, text: "Can we do five weeks?" },
          token
        );
        const again = (yield* start()).body.messages[0];
        const history = yield* call(
          "conversations.history",
          { channel },
          token
        );
        expect([
          again.ts,
          history.body.messages.map(
            (message: { reply_count: number; ts: string }) => [
              message.ts,
              message.reply_count,
            ]
          ),
        ]).toEqual([root.ts, [[root.ts, 1]]]);
      })
    ));
});
