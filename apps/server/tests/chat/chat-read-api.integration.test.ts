import { expect } from "bun:test";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { id } from "@avazal/fixtures/chat-board-builders";
import { BOARD_ME } from "@avazal/fixtures/chat-boards";
import { PAGES_BATCH, THREADS_BATCH } from "@avazal/schema/chat/api/read";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect, Option } from "effect";
import { bulkConversation } from "../../src/dev/seed/chat/bulk";
import type { ApiCall } from "../api-client";
import {
  ChatApiHarness,
  conversationNamed,
  signedIn,
  signedInWithBoard,
} from "./chat-read-harness";

interface Message {
  readonly content: RichText;
  readonly id: string;
}

interface Item {
  readonly actorId: string | null;
  readonly emoji: string | null;
  readonly kind: string;
  readonly message: Message;
}

const texts = (messages: readonly Message[]) =>
  messages.map((message) => plainText(message.content));

const bulk = (index: number) =>
  `Bulk message ${index} about the Harbor export and pricing`;

it.live(ChatApiHarness, 90_000)("chat read api", (it) => {
  it.effect("lists the connected workspace with its account", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-workspaces");
      const response = yield* call("/v1/chat/workspaces");
      expect(response.status).toBe(200);
      expect(
        response.body.map(
          (entry: {
            account: { memberId: string; status: string };
            sync: unknown;
            workspace: { id: string; name: string; provider: string };
          }) => [
            entry.workspace.id,
            entry.workspace.name,
            entry.workspace.provider,
            entry.account.memberId,
            entry.account.status,
            entry.sync,
          ]
        )
      ).toEqual([
        [
          workspaceId,
          "Autumn",
          "sandbox",
          "U0CHARLIE",
          "active",
          { backfilled: 17, conversations: 17, complete: 17 },
        ],
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("the sidebar returns unread and mention counts for the board", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-sidebar");
      const response = yield* call(
        `/v1/chat/sidebar?workspaceId=${workspaceId}`
      );
      expect(response.status).toBe(200);
      expect(
        Object.fromEntries(
          response.body.rows.map(
            (row: {
              conversation: { dmMemberId: string | null; name: string | null };
              mentions: number;
              unread: number;
            }) => [
              row.conversation.name ?? row.conversation.dmMemberId,
              [row.unread, row.mentions],
            ]
          )
        )
      ).toEqual({
        general: [0, 0],
        design: [2, 1],
        eng: [0, 0],
        "billing-approvals": [0, 0],
        customers: [2, 0],
        leadership: [0, 0],
        "ext-northwind": [1, 0],
        "ext-stripe": [0, 0],
        "ext-vercel": [0, 0],
        "ext-linear": [0, 0],
        U0MAYA: [0, 0],
        U0DANIEL: [0, 0],
        U0PRIYA: [0, 0],
        "Maya, Daniel, Priya": [0, 0],
        U0SARAH: [0, 0],
        U0ANA: [0, 0],
        U0CHARLIE: [0, 0],
      });
    }).pipe(Effect.scoped)
  );

  it.effect("conversation detail carries the member count", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-detail");
      const design = yield* conversationNamed(call, workspaceId, "design");
      const response = yield* call(`/v1/chat/conversations/${design}`);
      expect(response.status).toBe(200);
      expect([
        response.body.conversation.name,
        response.body.conversation.kind,
        response.body.memberCount,
      ]).toEqual(["design", "channel", 6]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "resolves channel links by Avazal id and provider id for members only",
    () =>
      Effect.gen(function* () {
        const { call, workspaceId } = yield* signedInWithBoard("chat-refs");
        const design = yield* conversationNamed(call, workspaceId, "design");
        const detail = yield* call(`/v1/chat/conversations/${design}`);
        const slackUrl = `https://acme.slack.com/archives/${detail.body.conversation.externalId}/p1720000000123456`;
        const urls = [`https://www.avazal.com/o/${design}`, slackUrl];
        const resolved = yield* call("/v1/refs/resolve", {
          method: "POST",
          body: JSON.stringify({ urls }),
        });
        expect(resolved.status).toBe(200);
        expect(
          Object.values(resolved.body).map((summary) => [
            (summary as { id: string }).id,
            (summary as { title: string }).title,
            (summary as { message: string | null }).message,
          ])
        ).toEqual([
          [design, "design", null],
          [design, "design", "1720000000.123456"],
        ]);
        const stranger = yield* signedIn("chat-refs-stranger");
        const leaked = yield* stranger.call("/v1/refs/resolve", {
          method: "POST",
          body: JSON.stringify({ urls }),
        });
        expect(leaked.body).toEqual({});
        const searched = yield* call("/v1/refs/search?q=desi");
        expect(
          searched.body.map((summary: { id: string; title: string }) => [
            summary.id,
            summary.title,
          ])
        ).toEqual([[design, "design"]]);
      }).pipe(Effect.scoped)
  );

  it.effect("the design stream and its thread read back in order", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-stream");
      const design = yield* conversationNamed(call, workspaceId, "design");
      const page = yield* call(`/v1/chat/conversations/${design}/messages`);
      expect(page.status).toBe(200);
      expect(texts(page.body.messages)).toEqual([
        "Export script for Harbor is up. Run it against the sandbox first:\nbun run export --tenant harbor \\\n--since 2018-01-01 --format csv",
        "Call notes attached",
        "Northwind signed page is live",
        " new inbox layout — thoughts?",
        "",
      ]);
      expect(page.body.messages.at(-1)?.system?._tag).toBe("huddle");
      expect([page.body.hasOlder, page.body.hasNewer]).toEqual([false, false]);
      const signed: Message = page.body.messages[2];
      const thread = yield* call(
        `/v1/chat/conversations/${design}/messages/${signed.id}/replies`
      );
      expect(thread.status).toBe(200);
      expect(plainText(thread.body.root.content)).toBe(
        "Northwind signed page is live"
      );
      expect(texts(thread.body.replies)).toEqual([
        "Looks good. I'll wire the metrics into the dashboard today.",
        "Copy on the hero needs one more pass, I'll send it over.",
        "Thanks both. Let's walk Northwind through it on Thursday.",
      ]);
      const missing = yield* call(
        `/v1/chat/conversations/${design}/messages/1.000000/replies`
      );
      expect(missing.status).toBe(404);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "the pages batch returns each visible channel's newest page and nothing else",
    () =>
      Effect.gen(function* () {
        const { call, workspaceId } = yield* signedInWithBoard("chat-pages");
        const design = yield* conversationNamed(call, workspaceId, "design");
        const eng = yield* conversationNamed(call, workspaceId, "eng");
        const pagesOf = (caller: ApiCall, ids: readonly string[]) =>
          caller(`/v1/chat/workspaces/${workspaceId}/pages`, {
            method: "POST",
            body: JSON.stringify({ conversationIds: ids }),
          });
        const batch = yield* pagesOf(call, [design, "chcv_missing", eng]);
        const single = yield* call(`/v1/chat/conversations/${design}/messages`);
        expect(batch.status).toBe(200);
        expect(
          batch.body.pages.map(
            (page: { conversation: { id: string } }) => page.conversation.id
          )
        ).toEqual([design, eng]);
        expect(texts(batch.body.pages[0].messages)).toEqual(
          texts(single.body.messages)
        );
        const stranger = yield* signedIn("chat-pages-stranger");
        const foreign = yield* pagesOf(stranger.call, [design, eng]);
        expect([foreign.status, foreign.body.pages]).toEqual([200, []]);
        const tooMany = yield* pagesOf(
          call,
          Array.from({ length: PAGES_BATCH + 1 }, () => design)
        );
        expect(tooMany.status).toBe(400);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the threads batch returns each visible thread's replies and nothing else",
    () =>
      Effect.gen(function* () {
        const { call, workspaceId } = yield* signedInWithBoard("chat-threads");
        const design = yield* conversationNamed(call, workspaceId, "design");
        const page = yield* call(`/v1/chat/conversations/${design}/messages`);
        const rootId: string = page.body.messages[2].id;
        const threadsOf = (
          caller: ApiCall,
          workspace: string,
          threads: readonly { conversationId: string; rootId: string }[]
        ) =>
          caller(`/v1/chat/workspaces/${workspace}/threads`, {
            method: "POST",
            body: JSON.stringify({ threads }),
          });
        const wanted = { conversationId: design, rootId };
        const batch = yield* threadsOf(call, workspaceId, [
          wanted,
          { conversationId: design, rootId: "1.000000" },
          { conversationId: "chcv_missing", rootId },
        ]);
        const single = yield* call(
          `/v1/chat/conversations/${design}/messages/${rootId}/replies`
        );
        expect(batch.status).toBe(200);
        expect(
          batch.body.threads.map(
            (thread: { root: Message; replies: Message[] }) => [
              thread.root.id,
              texts(thread.replies),
            ]
          )
        ).toEqual([[rootId, texts(single.body.replies)]]);
        const stranger = yield* signedIn("chat-threads-stranger");
        const foreign = yield* threadsOf(stranger.call, workspaceId, [wanted]);
        expect([foreign.status, foreign.body.threads]).toEqual([200, []]);
        const elsewhere = yield* threadsOf(call, "chws_elsewhere", [wanted]);
        expect([elsewhere.status, elsewhere.body.threads]).toEqual([200, []]);
        const tooMany = yield* threadsOf(
          call,
          workspaceId,
          Array.from({ length: THREADS_BATCH + 1 }, () => wanted)
        );
        expect(tooMany.status).toBe(400);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "history the provider still holds keeps the stream open until backfill completes",
    () =>
      Effect.gen(function* () {
        const { call, workspaceId } =
          yield* signedInWithBoard("chat-backfilling");
        const design = yield* conversationNamed(call, workspaceId, "design");
        const db = yield* Database;
        const path = `/v1/chat/conversations/${design}/messages`;
        const state = (completed: Date | null) =>
          Effect.promise(() =>
            db
              .update(chatConversation)
              .set({
                backfillPageToken:
                  completed === null ? "1700000000.000100" : null,
                backfillCompletedAt: completed,
              })
              .where(eq(chatConversation.id, design))
          );
        yield* state(null);
        const latest = yield* call(path);
        expect([
          latest.body.messages.length,
          latest.body.hasOlder,
          latest.body.backfilling,
        ]).toEqual([5, true, true]);
        const oldest: Message = latest.body.messages[0];
        const older = yield* call(`${path}?before=${oldest.id}`);
        expect([
          older.status,
          older.body.messages.length,
          older.body.hasOlder,
          older.body.backfilling,
        ]).toEqual([200, 0, true, true]);
        yield* state(new Date());
        const done = yield* call(path);
        expect([done.body.hasOlder, done.body.backfilling]).toEqual([
          false,
          false,
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect("a long stream pages older, newer and around a message", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-paging");
      const now = new Date(yield* Clock.currentTimeMillis);
      yield* (yield* ChatStore).apply(
        workspaceId,
        bulkConversation(BOARD_ME, [BOARD_ME, id("U0MAYA")], 1, now)
      );
      const conversation = yield* conversationNamed(
        call,
        workspaceId,
        "bulk-1"
      );
      const path = `/v1/chat/conversations/${conversation}/messages`;
      const latest = yield* call(path);
      const latestTexts = texts(latest.body.messages);
      expect([
        latestTexts.length,
        latestTexts[0],
        latestTexts[1],
        latestTexts.at(-1),
        latest.body.hasOlder,
        latest.body.hasNewer,
      ]).toEqual([
        50,
        " bulk message 1950 needs a look",
        bulk(1951),
        bulk(1999),
        true,
        false,
      ]);
      const oldestShown: Message = latest.body.messages[0];
      const older = yield* call(`${path}?before=${oldestShown.id}`);
      const olderTexts = texts(older.body.messages);
      expect([
        olderTexts.length,
        olderTexts[0],
        olderTexts[3],
        olderTexts[4],
        olderTexts.at(-1),
        older.body.hasOlder,
        older.body.hasNewer,
      ]).toEqual([
        50,
        bulk(1897),
        " bulk message 1900 needs a look",
        bulk(1904),
        bulk(1949),
        true,
        true,
      ]);
      const newestOlder: Message = older.body.messages.at(-1);
      const newer = yield* call(`${path}?after=${newestOlder.id}`);
      expect(texts(newer.body.messages)).toEqual(latestTexts);
      expect([newer.body.hasOlder, newer.body.hasNewer]).toEqual([true, false]);
      const wide = yield* call(`${path}?before=${oldestShown.id}&limit=120`);
      const wideTexts = texts(wide.body.messages);
      expect([
        wideTexts.length,
        wideTexts.slice(-olderTexts.length),
        wide.body.hasOlder,
      ]).toEqual([120, olderTexts, true]);
      const unknown = yield* call(`${path}?before=1.000000`);
      expect([
        unknown.body.messages.length,
        unknown.body.hasOlder,
        unknown.body.hasNewer,
      ]).toEqual([0, false, false]);
      const tooMany = yield* call(`${path}?limit=201`);
      expect(tooMany.status).toBe(400);
      const around = yield* call(`${path}?around=${newestOlder.id}`);
      const aroundTexts = texts(around.body.messages);
      expect([
        aroundTexts.length,
        aroundTexts[0],
        aroundTexts[24],
        aroundTexts[25],
        aroundTexts.at(-1),
      ]).toEqual([
        50,
        bulk(1925),
        bulk(1949),
        " bulk message 1950 needs a look",
        bulk(1974),
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("activity tabs, threads and emoji come from the store", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-activity");
      const tab = (name: string) =>
        Effect.map(
          call(`/v1/chat/activity?workspaceId=${workspaceId}&tab=${name}`),
          (response) =>
            response.body.items.map((item: Item) => [
              item.kind,
              item.actorId,
              item.emoji,
            ])
        );
      expect(yield* tab("all")).toEqual([
        ["reaction", "U0MAYA", "raised_hands"],
        ["reply", "U0MAYA", null],
        ["reply", "U0PRIYA", null],
        ["reply", "U0DANIEL", null],
        ["reply", "U0MAYA", null],
        ["reply", "U0PRIYA", null],
        ["mention", "U0DANIEL", null],
        ["mention", "U0PRIYA", null],
        ["reply", "U0DANIEL", null],
        ["reply", "U0AUTUMNBILL", null],
        ["reply", "U0SARAH", null],
        ["mention", "U0TOM", null],
        ["dm", "U0DANIEL", null],
        ["dm", "U0MAYA", null],
        ["dm", "U0MAYA", null],
        ["dm", "U0DANIEL", null],
        ["dm", "U0PRIYA", null],
        ["dm", "U0SARAH", null],
        ["dm", "U0ANA", null],
      ]);
      expect(yield* tab("mentions")).toEqual([
        ["mention", "U0DANIEL", null],
        ["mention", "U0PRIYA", null],
        ["mention", "U0TOM", null],
      ]);
      expect(yield* tab("threads")).toEqual([
        ["reply", "U0MAYA", null],
        ["reply", "U0PRIYA", null],
        ["reply", "U0DANIEL", null],
        ["reply", "U0MAYA", null],
        ["reply", "U0PRIYA", null],
        ["reply", "U0DANIEL", null],
        ["reply", "U0AUTUMNBILL", null],
        ["reply", "U0SARAH", null],
      ]);
      expect(yield* tab("reactions")).toEqual([
        ["reaction", "U0MAYA", "raised_hands"],
      ]);
      expect((yield* tab("dms")).map((item: unknown[]) => item[1])).toEqual([
        "U0DANIEL",
        "U0MAYA",
        "U0MAYA",
        "U0DANIEL",
        "U0PRIYA",
        "U0SARAH",
        "U0ANA",
      ]);
      const threads = yield* call(
        `/v1/chat/threads?workspaceId=${workspaceId}`
      );
      expect(
        threads.body.threads.map(
          (thread: { replies: readonly Message[]; root: Message }) => [
            plainText(thread.root.content),
            thread.replies.length,
          ]
        )
      ).toEqual([
        ["", 3],
        ["Northwind signed page is live", 3],
        ["Deploy approval: billing-api v2.14 to production", 2],
      ]);
      expect(threads.body.hasMore).toBe(false);
      const first = yield* call(
        `/v1/chat/threads?workspaceId=${workspaceId}&limit=1`
      );
      expect(first.body.threads).toHaveLength(1);
      expect(first.body.hasMore).toBe(true);
      const emoji = yield* call(`/v1/chat/workspaces/${workspaceId}/emoji`);
      expect(emoji.body).toEqual([
        {
          name: "autumn",
          url: "/dev/logos/autumn.svg",
          aliasFor: null,
        },
        { name: "shipit", url: null, aliasFor: "squirrel" },
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("people search matches name prefixes and profiles load", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-people");
      const search = (query: string) =>
        Effect.map(
          call(
            `/v1/chat/workspaces/${workspaceId}/members?query=${encodeURIComponent(query)}`
          ),
          (response) =>
            response.body.map((member: { name: string }) => member.name)
        );
      expect(yield* search("ma")).toEqual(["Maya Chen"]);
      expect(yield* search("r")).toEqual(["Ana Ruiz", "Priya Raman"]);
      expect(yield* search("%")).toEqual([]);
      const profile = yield* call(
        `/v1/chat/workspaces/${workspaceId}/members/U0MAYA`
      );
      expect(profile.status).toBe(200);
      expect([
        profile.body.member.name,
        profile.body.member.title,
        profile.body.member.status,
        profile.body.presence?.state,
      ]).toEqual([
        "Maya Chen",
        "Design lead",
        { emoji: ":palm_tree:", text: "Back Monday", expiresAt: null },
        "active",
      ]);
      const unknown = yield* call(
        `/v1/chat/workspaces/${workspaceId}/members/U0NOBODY`
      );
      expect(unknown.status).toBe(404);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "the file lookup only finds files in the viewer's conversations",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId } = yield* signedInWithBoard("chat-files");
        const stranger = yield* signedIn("chat-files-stranger");
        const reads = yield* ChatReads;
        const notes = yield* reads.file(owner, workspaceId, id("F0CALLNOTES"));
        expect(Option.map(notes, ({ file }) => file.title)).toEqual(
          Option.some("Harbor PM — call notes.pdf")
        );
        expect(
          Option.isNone(
            yield* reads.file(stranger.owner, workspaceId, id("F0CALLNOTES"))
          )
        ).toBe(true);
        expect(
          Option.isNone(yield* reads.file(owner, workspaceId, id("F0NOPE")))
        ).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect("another user and unjoined conversations are not found", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-owner");
      const design = yield* conversationNamed(call, workspaceId, "design");
      yield* (yield* ChatStore).apply(workspaceId, [
        {
          _tag: "ConversationUpserted",
          conversation: {
            externalId: id("C0UNJOINED"),
            kind: "channel",
            name: "unjoined",
            topic: null,
            purpose: null,
            dmMemberId: null,
            shared: "none",
            archived: false,
            readOnly: false,
            postingRestricted: false,
            threadsRestricted: false,
            tabs: [],
            huddle: null,
          },
        },
      ]);
      const db = yield* Database;
      const [unjoined] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.workspaceId, workspaceId),
              eq(chatConversation.externalId, "C0UNJOINED")
            )
          )
      );
      expect(
        (yield* call(`/v1/chat/conversations/${unjoined?.id}`)).status
      ).toBe(404);
      expect(
        (yield* call(`/v1/chat/conversations/${unjoined?.id}/messages`)).status
      ).toBe(404);
      const stranger = yield* signedIn("chat-stranger");
      const statuses = yield* Effect.all(
        [
          `/v1/chat/sidebar?workspaceId=${workspaceId}`,
          `/v1/chat/conversations/${design}`,
          `/v1/chat/conversations/${design}/messages`,
          `/v1/chat/activity?workspaceId=${workspaceId}`,
          `/v1/chat/threads?workspaceId=${workspaceId}`,
          `/v1/chat/workspaces/${workspaceId}/emoji`,
          `/v1/chat/workspaces/${workspaceId}/members`,
          `/v1/chat/workspaces/${workspaceId}/members/U0MAYA`,
          `/v1/chat/events/list?workspaceId=${workspaceId}&after=0`,
        ].map((path) =>
          Effect.map(stranger.call(path), (response) => response.status)
        )
      );
      expect(statuses).toEqual([404, 404, 404, 404, 404, 404, 404, 404, 404]);
      expect((yield* stranger.call("/v1/chat/workspaces")).body).toEqual([]);
    }).pipe(Effect.scoped)
  );
});
