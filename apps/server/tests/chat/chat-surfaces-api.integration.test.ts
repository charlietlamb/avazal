import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation, chatEvent, chatMessage } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Document } from "@avazal/schema/documents/documents";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Effect, Schema } from "effect";
import { makeFetch } from "../../src/app";
import { API_ORIGIN } from "../worker/worker-harness";
import {
  ChatApiHarness,
  ChatSandboxHarness,
  conversationNamed,
  signedInWithBoard,
} from "./chat-read-harness";
import { connectSlack, SLACK, uploadForm } from "./chat-write-harness";

const NOT_ID = /[^A-Z0-9]/g;

const idOf = (slug: string) => slug.toUpperCase().replace(NOT_ID, "");

const json = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const section = (text: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
});

const connectWithChannel = (
  slug: string,
  kind: "public_channel" | "private_channel" = "public_channel"
) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const channel = `C0${idOf(slug)}`;
    yield* fake.addConversation({
      id: channel,
      kind,
      name: slug,
      members: [`U0${idOf(slug)}`, SLACK.bob],
    });
    const connected = yield* connectSlack(slug);
    return {
      ...connected,
      channel,
      conversationId: connected.conversationOf(channel),
    };
  });

const rawGet = (
  session: { readonly jar: { readonly header: () => string } },
  path: string,
  headers: Record<string, string> = {}
) =>
  Effect.gen(function* () {
    const fetch = yield* makeFetch;
    return yield* Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API_ORIGIN}${path}`, {
          headers: { ...headers, cookie: session.jar.header() },
        })
      );
      return {
        status: response.status,
        contentType: response.headers.get("content-type"),
        disposition: response.headers.get("content-disposition"),
        cache: response.headers.get("cache-control"),
        etag: response.headers.get("etag"),
        range: response.headers.get("content-range"),
        text: await response.text(),
      };
    });
  });

const nowSeconds = Effect.map(Clock.currentTimeMillis, (millis) =>
  Math.floor(millis / 1000)
);

it.live(ChatApiHarness, 180_000)("chat surfaces api", (it) => {
  it.effect("bookmarks add, edit, list and remove round-trip to Slack", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, channel, conversationId } =
        yield* connectWithChannel("surf-bookmarks");
      const path = `/v1/chat/conversations/${conversationId}/bookmarks`;
      const added = yield* call(
        path,
        json("POST", { title: "Pilot brief", url: "https://docs.example/p" })
      );
      expect(added.status).toBe(201);
      expect({ ...added.body, id: "B" }).toEqual({
        id: "B",
        kind: "link",
        title: "Pilot brief",
        url: "https://docs.example/p",
        emoji: null,
        iconUrl: null,
        parentId: null,
      });
      const edited = yield* call(
        `${path}/${added.body.id}`,
        json("PATCH", { title: "Northwind brief" })
      );
      const listed = yield* call(path, json("GET"));
      expect([edited.status, listed.body.bookmarks]).toEqual([
        200,
        [{ ...added.body, title: "Northwind brief" }],
      ]);
      expect(
        (yield* fake.surfaces.bookmarks(channel)).map((entry) => entry.title)
      ).toEqual(["Northwind brief"]);
      const removed = yield* call(`${path}/${added.body.id}`, json("DELETE"));
      expect(removed.status).toBe(204);
      expect(yield* fake.surfaces.bookmarks(channel)).toEqual([]);
      const invalid = yield* call(
        path,
        json("POST", { title: "Bad", url: "ftp://nope" })
      );
      expect(invalid.status).toBe(400);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "pins list applies Slack's pins and serves pinned from the store",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const db = yield* Database;
        const { call, channel, conversationId, memberId, refresh } =
          yield* connectWithChannel("surf-pins");
        const first = yield* fake.post({
          channel,
          user: memberId,
          text: "Pinned in Slack first",
          extra: { pinned_to: [channel] },
        });
        const second = yield* fake.post({
          channel,
          user: SLACK.bob,
          text: "Pinned later",
        });
        yield* refresh(channel);
        const conversation = yield* fake.conversation(channel);
        if (conversation === undefined) {
          return yield* Effect.dieMessage("no fake conversation");
        }
        conversation.messages = conversation.messages.map((message) => {
          if (message.ts === first.ts) {
            return { ...message, pinned_to: undefined };
          }
          return message.ts === second.ts
            ? { ...message, pinned_to: [channel] }
            : message;
        });
        const pins = yield* call(
          `/v1/chat/conversations/${conversationId}/pins`,
          json("GET")
        );
        expect([
          pins.status,
          pins.body.messages.map((message: { id: string }) => message.id),
          pins.body.messages[0]?.pinned,
        ]).toEqual([200, [second.ts], true]);
        const stored = yield* Effect.promise(() =>
          db
            .select({
              id: chatMessage.externalId,
              pinned: chatMessage.isPinned,
            })
            .from(chatMessage)
            .where(eq(chatMessage.conversationId, conversationId))
            .orderBy(chatMessage.externalId)
        );
        expect(stored).toEqual([
          { id: first.ts, pinned: false },
          { id: second.ts, pinned: true },
        ]);
        const eventCount = Effect.promise(() =>
          db.$count(chatEvent, eq(chatEvent.conversationId, conversationId))
        );
        const before = yield* eventCount;
        const again = yield* call(
          `/v1/chat/conversations/${conversationId}/pins`,
          json("GET")
        );
        expect([again.status, (yield* eventCount) - before]).toEqual([200, 0]);
        yield* fake.rateLimit("pins.list", "60 seconds");
        const busy = yield* call(
          `/v1/chat/conversations/${conversationId}/pins`,
          json("GET")
        );
        expect([
          busy.status,
          busy.body.messages.map((message: { id: string }) => message.id),
        ]).toEqual([200, [second.ts]]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "canvases lists every canvas and list in held channels once, titled from Slack when the tab has no label",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const me = `U0${idOf("surf-canvases")}`;
        const canvas = (title: string, user: string = SLACK.bob) =>
          fake.surfaces.addCanvas({
            title,
            html: `<h1>${title}</h1>`,
            markdown: title,
            user,
          });
        const roadmap = yield* canvas("Roadmap draft", me);
        const pilot = yield* canvas("Northwind pilot plan");
        const hidden = yield* canvas("Board pack");
        const hiring = yield* canvas("Hiring plan");
        const archived = yield* canvas("Old launch");
        const list = yield* fake.surfaces.addList({
          title: "Launch tracker",
          user: SLACK.bob,
          schema: [],
          items: [],
        });
        const sharedList = yield* fake.surfaces.addList({
          title: "Shared tracker",
          user: SLACK.bob,
          schema: [],
          items: [],
        });
        yield* fake.addConversation({
          id: "C0CANVTABS",
          kind: "public_channel",
          name: "canvas-tabs",
          members: [me, SLACK.bob],
          tabs: [
            { type: "canvas", fileId: roadmap, label: "Roadmap" },
            { type: "canvas", fileId: pilot, label: "" },
            { type: "canvas", fileId: hiring, label: "" },
            { type: "list", fileId: list.id, label: "Tracker" },
          ],
        });
        yield* fake.addConversation({
          id: "C0CANVOUT",
          kind: "public_channel",
          name: "canvas-outside",
          members: [SLACK.bob],
          tabs: [{ type: "canvas", fileId: hidden, label: "Board pack" }],
        });
        yield* fake.addConversation({
          id: "C0CANVOLD",
          kind: "public_channel",
          name: "canvas-archived",
          members: [me, SLACK.bob],
          archived: true,
          tabs: [{ type: "canvas", fileId: archived, label: "Old launch" }],
        });
        yield* fake.addConversation({
          id: "C0CANVNEW",
          kind: "public_channel",
          name: "canvas-newest-share",
          members: [me, SLACK.bob],
        });
        yield* fake.shareFile(fake.baseUrl, {
          channel: "C0CANVTABS",
          fileId: sharedList.id,
          user: SLACK.bob,
        });
        yield* fake.shareFile(fake.baseUrl, {
          channel: "C0CANVNEW",
          fileId: sharedList.id,
          user: SLACK.bob,
        });
        yield* fake.shareFile(fake.baseUrl, {
          channel: "C0CANVTABS",
          fileId: pilot,
          user: SLACK.bob,
        });
        yield* fake.shareFile(fake.baseUrl, {
          channel: "C0CANVOUT",
          fileId: hidden,
          user: SLACK.bob,
        });
        const { call, conversationOf, workspaceId } =
          yield* connectSlack("surf-canvases");
        const directory = `/v1/chat/workspaces/${workspaceId}/canvases`;
        expect(
          (yield* call(directory, json("GET"))).body.canvases
        ).toContainEqual(
          expect.objectContaining({
            fileId: sharedList.id,
            conversationId: conversationOf("C0CANVNEW"),
          })
        );
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({ isArchived: true })
            .where(eq(chatConversation.id, conversationOf("C0CANVNEW")))
        );
        const connected = yield* call(
          "/v1/documents/slack/connect",
          json("POST", {
            conversationId: conversationOf("C0CANVTABS"),
            fileId: roadmap,
          })
        );
        expect(connected.status).toBe(200);
        const { node } = yield* Schema.decodeUnknown(Document)(connected.body);
        const found = yield* call(directory, json("GET"));
        expect([found.status, found.body]).toEqual([
          200,
          {
            canvases: [
              {
                kind: "canvas",
                fileId: hiring,
                title: "Hiring plan",
                conversationId: conversationOf("C0CANVTABS"),
                documentId: null,
              },
              {
                kind: "canvas",
                fileId: pilot,
                title: "Northwind pilot plan",
                conversationId: conversationOf("C0CANVTABS"),
                documentId: null,
              },
              {
                kind: "canvas",
                fileId: roadmap,
                title: "Roadmap",
                conversationId: conversationOf("C0CANVTABS"),
                documentId: node.id,
              },
              {
                kind: "list",
                fileId: sharedList.id,
                title: "Shared tracker",
                conversationId: conversationOf("C0CANVTABS"),
                documentId: null,
              },
              {
                kind: "list",
                fileId: list.id,
                title: "Tracker",
                conversationId: conversationOf("C0CANVTABS"),
                documentId: null,
              },
            ],
          },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect("canvas returns the provider HTML with editor and link", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, conversationId, channel } =
        yield* connectWithChannel("surf-canvas");
      const fileId = yield* fake.surfaces.addCanvas({
        title: "Northwind pilot plan",
        html: "<h1>Northwind pilot plan</h1><p>Six weeks.</p>",
        user: SLACK.bob,
      });
      const canvas = yield* call(
        `/v1/chat/conversations/${conversationId}/canvases/${fileId}`,
        json("GET")
      );
      expect(canvas.status).toBe(200);
      expect({ ...canvas.body, editedAt: typeof canvas.body.editedAt }).toEqual(
        {
          fileId,
          title: "Northwind pilot plan",
          html: "<h1>Northwind pilot plan</h1><p>Six weeks.</p>",
          editedBy: SLACK.bob,
          editedAt: "string",
          link: {
            appUrl: `slack://channel?team=${SLACK.team}&id=${channel}`,
            webUrl: `https://app.slack.com/client/${SLACK.team}/${channel}`,
          },
        }
      );
    }).pipe(Effect.scoped)
  );

  it.effect("lists read columns and items and write a cell back to Slack", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, conversationId } = yield* connectWithChannel("surf-list");
      const list = yield* fake.surfaces.addList({
        title: "Q4 launch tracker",
        user: SLACK.bob,
        schema: [
          { id: "Col0", name: "Item", type: "text", is_primary_column: true },
          {
            id: "Col1",
            name: "Status",
            type: "select",
            options: {
              choices: [
                { value: "OptTodo", label: "Not started" },
                { value: "OptDone", label: "Done", color: "green" },
              ],
            },
          },
          { id: "Col2", name: "Assignee", type: "user" },
          { id: "Col3", name: "Due", type: "date" },
        ],
        items: [
          {
            fields: {
              Col0: { text: "Rate card in billing settings" },
              Col1: { select: ["OptTodo"] },
              Col2: { user: [SLACK.bob] },
              Col3: { date: ["2026-10-14"] },
            },
          },
        ],
      });
      const [itemId] = list.itemIds;
      const path = `/v1/chat/conversations/${conversationId}/lists/${list.id}`;
      const read = yield* call(path, json("GET"));
      expect(read.status).toBe(200);
      expect({
        title: read.body.title,
        columns: read.body.columns.map(
          (column: { name: string; kind: string; editable: boolean }) => [
            column.name,
            column.kind,
            column.editable,
          ]
        ),
        items: read.body.items,
        members: read.body.members.map(
          (member: { externalId: string }) => member.externalId
        ),
      }).toEqual({
        title: "Q4 launch tracker",
        columns: [
          ["Item", "text", true],
          ["Status", "select", true],
          ["Assignee", "person", true],
          ["Due", "date", true],
        ],
        items: [
          {
            id: itemId,
            cells: {
              Col0: { _tag: "Text", text: "Rate card in billing settings" },
              Col1: { _tag: "Select", optionIds: ["OptTodo"] },
              Col2: { _tag: "Person", memberIds: [SLACK.bob] },
              Col3: { _tag: "Date", date: "2026-10-14" },
            },
          },
        ],
        members: [SLACK.bob],
      });
      const updated = yield* call(
        `${path}/items/${itemId}`,
        json("PATCH", {
          columnId: "Col1",
          cell: { _tag: "Select", optionIds: ["OptDone"] },
        })
      );
      expect([updated.status, updated.body.cells.Col1]).toEqual([
        200,
        { _tag: "Select", optionIds: ["OptDone"] },
      ]);
      const stored = yield* fake.surfaces.listItem(list.id, itemId ?? "");
      expect(stored?.fields.get("Col1")).toEqual({
        select: ["OptDone"],
        value: ["OptDone"],
      });
      const wrong = yield* call(
        `${path}/items/${itemId}`,
        json("PATCH", {
          columnId: "Col3",
          cell: { _tag: "Checkbox", checked: true },
        })
      );
      expect(wrong).toEqual({
        status: 422,
        body: { _tag: "ChatRejected", reason: "Due takes a date value" },
      });

      yield* fake.surfaces.setListsAllowed(false);
      const refused = yield* call(path, json("GET"));
      yield* fake.surfaces.setListsAllowed(true);
      expect(refused).toEqual({
        status: 422,
        body: {
          _tag: "ChatRejected",
          reason: "Your Slack plan doesn't include this",
        },
      });
    }).pipe(Effect.scoped)
  );

  it.effect(
    "files filter by kind, sort, and stream bytes to members only",
    () =>
      Effect.gen(function* () {
        const { call, session, workspaceId, conversationId } =
          yield* connectWithChannel("surf-files", "private_channel");
        const upload = (name: string, type: string, body: string) =>
          Effect.gen(function* () {
            const form = new FormData();
            form.set("file", new File([body], name, { type }));
            const uploaded = yield* uploadForm(session, workspaceId, form);
            expect(uploaded.status).toBe(201);
            return uploaded.body.fileId as string;
          });
        const image = yield* upload("zebra.png", "image/png", "png-bytes!");
        const notes = yield* upload("alpha-notes.txt", "text/plain", "hi");
        const sent = yield* call(
          `/v1/chat/conversations/${conversationId}/messages`,
          json("POST", {
            content: section("Two files"),
            fileIds: [image, notes],
          })
        );
        expect(sent.status).toBe(201);

        const names = (body: {
          readonly files: readonly { file: { name: string }; kind: string }[];
        }) => body.files.map((entry) => [entry.file.name, entry.kind]);
        const all = yield* call(
          `/v1/chat/workspaces/${workspaceId}/files?sort=name`,
          json("GET")
        );
        const images = yield* call(
          `/v1/chat/workspaces/${workspaceId}/files?kind=images`,
          json("GET")
        );
        const bySize = yield* call(
          `/v1/chat/conversations/${conversationId}/files?sort=size`,
          json("GET")
        );
        const searched = yield* call(
          `/v1/chat/conversations/${conversationId}/files?query=alpha`,
          json("GET")
        );
        expect([
          names(all.body),
          names(images.body),
          names(bySize.body),
          names(searched.body),
        ]).toEqual([
          [
            ["alpha-notes.txt", "documents"],
            ["zebra.png", "images"],
          ],
          [["zebra.png", "images"]],
          [
            ["zebra.png", "images"],
            ["alpha-notes.txt", "documents"],
          ],
          [["alpha-notes.txt", "documents"]],
        ]);
        expect(all.body.files[0]?.conversationId).toBe(conversationId);

        const bytes = yield* rawGet(
          session,
          `/v1/chat/workspaces/${workspaceId}/files/${image}`
        );
        const download = yield* rawGet(
          session,
          `/v1/chat/workspaces/${workspaceId}/files/${image}?download=1&variant=thumb`
        );
        expect([bytes, download.disposition, download.text]).toEqual([
          {
            status: 200,
            contentType: "image/png",
            disposition: `inline; filename="zebra.png"; filename*=UTF-8''zebra.png`,
            cache: "private, max-age=604800, immutable",
            etag: `"${image}:full"`,
            range: null,
            text: "png-bytes!",
          },
          `attachment; filename="zebra.png"; filename*=UTF-8''zebra.png`,
          "png-bytes!",
        ]);

        const partial = yield* rawGet(
          session,
          `/v1/chat/workspaces/${workspaceId}/files/${image}?variant=full`,
          { range: "bytes=4-" }
        );
        const ignored = yield* rawGet(
          session,
          `/v1/chat/workspaces/${workspaceId}/files/${image}?variant=full`,
          { range: "bytes=0-1,4-5" }
        );
        expect([
          [partial.status, partial.range, partial.text],
          [ignored.status, ignored.range, ignored.text],
        ]).toEqual([
          [206, "bytes 4-9/10", "bytes!"],
          [200, null, "png-bytes!"],
        ]);

        const embedded = yield* upload("canvas-shot.png", "image/png", "shot");
        const unshared = yield* rawGet(
          session,
          `/v1/chat/workspaces/${workspaceId}/files/${embedded}?variant=full`
        );
        expect([unshared.status, unshared.text]).toEqual([200, "shot"]);

        const stranger = yield* connectSlack("surf-stranger");
        const foreign = yield* rawGet(
          stranger.session,
          `/v1/chat/workspaces/${stranger.workspaceId}/files/${image}`
        );
        expect(foreign.status).toBe(404);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "huddles split live and recent and follow the end of a huddle",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const {
          call,
          channel,
          conversationId,
          memberId,
          refresh,
          workspaceId,
        } = yield* connectWithChannel("surf-huddles");
        const now = yield* nowSeconds;
        const huddle = (room: Record<string, unknown>) =>
          fake.post({
            channel,
            user: memberId,
            text: "",
            extra: { subtype: "huddle_thread", room },
          });
        const ended = yield* huddle({
          date_start: now - 7200,
          date_end: now - 6000,
          participant_history: [memberId, SLACK.bob],
        });
        const live = yield* huddle({
          date_start: now - 300,
          date_end: 0,
          participants: [memberId, SLACK.bob],
        });
        yield* refresh(channel);
        const path = `/v1/chat/workspaces/${workspaceId}/huddles`;
        const before = yield* call(path, json("GET"));
        expect({
          live: before.body.live,
          recent: before.body.recent.map(
            (entry: { messageId: string; endedAt: string }) => [
              entry.messageId,
              entry.endedAt,
            ]
          ),
          members: before.body.members
            .map((member: { externalId: string }) => member.externalId)
            .toSorted(),
        }).toEqual({
          live: [
            {
              conversationId,
              messageId: live.ts,
              startedAt: new Date((now - 300) * 1000).toISOString(),
              endedAt: null,
              memberIds: [memberId, SLACK.bob],
              notesFileId: null,
              replyCount: 0,
              join: {
                appUrl: `slack://huddle?team=${SLACK.team}&id=${channel}`,
                webUrl: `https://app.slack.com/huddle/${SLACK.team}/${channel}`,
              },
            },
          ],
          recent: [[ended.ts, new Date((now - 6000) * 1000).toISOString()]],
          members: [SLACK.bob, memberId].toSorted(),
        });

        const conversation = yield* fake.conversation(channel);
        if (conversation === undefined) {
          return yield* Effect.dieMessage("no fake conversation");
        }
        conversation.messages = conversation.messages.map((message) =>
          message.ts === live.ts
            ? {
                ...message,
                room: {
                  date_start: now - 300,
                  date_end: now - 10,
                  participant_history: [memberId, SLACK.bob],
                },
              }
            : message
        );
        yield* refresh(channel);
        const after = yield* call(path, json("GET"));
        expect([
          after.body.live,
          after.body.recent.map(
            (entry: { messageId: string }) => entry.messageId
          ),
        ]).toEqual([[], [live.ts, ended.ts]]);
      }).pipe(Effect.scoped)
  );

  it.effect("sent lists only the viewer's own messages, newest first", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, channel, conversationId, refresh, workspaceId } =
        yield* connectWithChannel("surf-sent");
      const post = (text: string) =>
        call(
          `/v1/chat/conversations/${conversationId}/messages`,
          json("POST", { content: section(text) })
        );
      const first = yield* post("First from me");
      yield* fake.post({ channel, user: SLACK.bob, text: "From Bob" });
      const second = yield* post("Second from me");
      yield* refresh(channel);
      const sent = yield* call(
        `/v1/chat/workspaces/${workspaceId}/sent`,
        json("GET")
      );
      expect(
        sent.body.messages
          .filter(
            (message: { conversationId: string }) =>
              message.conversationId === conversationId
          )
          .map((message: { id: string }) => message.id)
      ).toEqual([second.body.id, first.body.id]);
    }).pipe(Effect.scoped)
  );
});

it.live(ChatSandboxHarness, 120_000)(
  "chat surfaces on the sandbox board",
  (it) => {
    it.effect("the board serves its canvas, list, bookmarks and huddles", () =>
      Effect.gen(function* () {
        const { call, workspaceId } = yield* signedInWithBoard("surf-sandbox");
        const design = yield* conversationNamed(call, workspaceId, "design");
        const canvas = yield* call(
          `/v1/chat/conversations/${design}/canvases/F0PILOTPLAN`,
          json("GET")
        );
        const list = yield* call(
          `/v1/chat/conversations/${design}/lists/F0LAUNCHLIST`,
          json("GET")
        );
        const bookmarks = yield* call(
          `/v1/chat/conversations/${design}/bookmarks`,
          json("GET")
        );
        const huddles = yield* call(
          `/v1/chat/workspaces/${workspaceId}/huddles`,
          json("GET")
        );
        const canvases = yield* call(
          `/v1/chat/workspaces/${workspaceId}/files?kind=canvases`,
          json("GET")
        );
        expect({
          canvas: [canvas.status, canvas.body.title, canvas.body.editedBy],
          list: [
            list.body.title,
            list.body.items.length,
            list.body.columns.length,
          ],
          bookmarks: bookmarks.body.bookmarks.map(
            (bookmark: { title: string }) => bookmark.title
          ),
          live: huddles.body.live.map(
            (entry: { replyCount: number; join: unknown }) => [
              entry.replyCount,
              entry.join,
            ]
          ),
          recent: huddles.body.recent.map(
            (entry: { notesFileId: string | null }) => entry.notesFileId
          ),
          canvasFiles: canvases.body.files.map(
            (entry: { file: { id: string } }) => entry.file.id
          ),
        }).toEqual({
          canvas: [200, "Northwind pilot plan", "U0DANIEL"],
          list: ["Q4 launch tracker", 6, 5],
          bookmarks: ["Pilot brief", "Northwind docs", "Signed contract"],
          live: [[4, null]],
          recent: ["F0ENGNOTES", "F0CUSTNOTES", null],
          canvasFiles: ["F0ENGNOTES", "F0CUSTNOTES"],
        });
        const updated = yield* call(
          `/v1/chat/conversations/${design}/lists/F0LAUNCHLIST/items/Rec0FAQ`,
          json("PATCH", {
            columnId: "ColStatus",
            cell: { _tag: "Select", optionIds: ["OptDone"] },
          })
        );
        expect(updated.body.cells.ColStatus).toEqual({
          _tag: "Select",
          optionIds: ["OptDone"],
        });
      }).pipe(Effect.scoped)
    );
  }
);
