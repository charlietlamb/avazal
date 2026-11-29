import { expect } from "bun:test";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import { Database } from "@avazal/db/client";
import { chatMessage, member } from "@avazal/db/schema";
import {
  DEFAULT_REACTION_SIGNALS,
  DEFAULT_REACTION_TRIGGERS,
} from "@avazal/schema/assistant/reactions";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { DEFAULT_NOTICE_SETTINGS } from "@avazal/schema/chat/notices/notice-settings";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import {
  ChatApiHarness,
  conversationNamed,
  signedIn,
  signedInWithBoard,
} from "./chat-read-harness";

interface Draft {
  readonly content: RichText;
  readonly conversationId: string;
  readonly threadRootId: string | null;
}

interface LaterItem {
  readonly message: { readonly content: RichText } | null;
  readonly messageId: string;
  readonly remindAt: string | null;
  readonly state: string;
}

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

const put = (body: unknown) => ({
  method: "PUT",
  body: JSON.stringify(body),
});

const drafted = (drafts: readonly Draft[]) =>
  drafts.map((draft) => [draft.threadRootId, plainText(draft.content)]);

const later = (items: readonly LaterItem[]) =>
  items.map((item) => [
    item.messageId,
    item.state,
    item.remindAt,
    item.message === null ? null : plainText(item.message.content),
  ]);

const designStream = (slug: string) =>
  Effect.gen(function* () {
    const board = yield* signedInWithBoard(slug);
    const design = yield* conversationNamed(
      board.call,
      board.workspaceId,
      "design"
    );
    const page = yield* board.call(`/v1/chat/conversations/${design}/messages`);
    const ids: readonly string[] = page.body.messages.map(
      (message: { readonly id: string }) => message.id
    );
    return { ...board, design, ids };
  });

const teammateOf = (owner: Session, workspaceId: ChatWorkspaceId) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const teammate = yield* signedIn("chat-saved-teammate");
    yield* Effect.promise(() =>
      db
        .update(member)
        .set({ organizationId: owner.organizationId })
        .where(eq(member.userId, teammate.owner.userId))
    );
    const accounts = yield* ChatAccounts;
    yield* accounts.upsertAccount({
      workspaceId,
      organizationId: owner.organizationId,
      userId: teammate.owner.userId,
      authAccountId: null,
      memberExternalId: ExternalId.make("U0MAYA"),
      scope: null,
    });
    return teammate;
  });

it.live(ChatApiHarness, 90_000)("chat saved api", (it) => {
  it.effect("drafts save, restore, overwrite and delete per thread", () =>
    Effect.gen(function* () {
      const { call, workspaceId, design, ids } =
        yield* designStream("chat-drafts");
      const root = ids[2];
      const list = `/v1/chat/drafts?workspaceId=${workspaceId}`;

      const saved = yield* call(
        "/v1/chat/drafts",
        put({
          conversationId: design,
          threadRootId: null,
          content: text("first"),
        })
      );
      yield* call(
        "/v1/chat/drafts",
        put({
          conversationId: design,
          threadRootId: root,
          content: text("in thread"),
        })
      );
      yield* call(
        "/v1/chat/drafts",
        put({
          conversationId: design,
          threadRootId: null,
          content: text("second"),
        })
      );
      const restored = yield* call(list);

      expect([saved.status, plainText(saved.body.content)]).toEqual([
        200,
        "first",
      ]);
      expect(drafted(restored.body.drafts)).toEqual([
        [null, "second"],
        [root, "in thread"],
      ]);

      const removed = yield* call(
        `/v1/chat/drafts?conversationId=${design}&threadRootId=${root}`,
        { method: "DELETE" }
      );
      expect(removed.status).toBe(204);
      expect(drafted((yield* call(list)).body.drafts)).toEqual([
        [null, "second"],
      ]);

      const removedTop = yield* call(
        `/v1/chat/drafts?conversationId=${design}`,
        { method: "DELETE" }
      );
      expect(removedTop.status).toBe(204);
      expect((yield* call(list)).body.drafts).toEqual([]);
    }).pipe(Effect.scoped)
  );

  it.effect("saving empty content deletes the draft and echoes it", () =>
    Effect.gen(function* () {
      const { call, workspaceId, design } = yield* designStream("chat-blank");
      const blank: RichText = {
        blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: "  " }] }],
      };
      yield* call(
        "/v1/chat/drafts",
        put({
          conversationId: design,
          threadRootId: null,
          content: text("keep?"),
        })
      );
      const cleared = yield* call(
        "/v1/chat/drafts",
        put({ conversationId: design, threadRootId: null, content: blank })
      );

      expect([cleared.status, cleared.body.content]).toEqual([200, blank]);
      expect(
        (yield* call(`/v1/chat/drafts?workspaceId=${workspaceId}`)).body.drafts
      ).toEqual([]);
    }).pipe(Effect.scoped)
  );

  it.effect("a draft with only files is kept and restores its files", () =>
    Effect.gen(function* () {
      const { call, workspaceId, design } = yield* designStream("chat-files");
      const file = {
        fileId: "F0AGENDA",
        name: "agenda.txt",
        mimeType: "text/plain",
        size: 44,
      };
      const blank: RichText = { blocks: [] };
      yield* call(
        "/v1/chat/drafts",
        put({
          conversationId: design,
          threadRootId: null,
          content: blank,
          files: [file],
        })
      );
      const list = `/v1/chat/drafts?workspaceId=${workspaceId}`;
      expect(
        (yield* call(list)).body.drafts.map(
          (draft: { readonly files: unknown }) => draft.files
        )
      ).toEqual([[file]]);

      yield* call(
        "/v1/chat/drafts",
        put({ conversationId: design, threadRootId: null, content: blank })
      );
      expect((yield* call(list)).body.drafts).toEqual([]);
    }).pipe(Effect.scoped)
  );

  it.effect("drafts belong to one user and need a visible conversation", () =>
    Effect.gen(function* () {
      const owner = yield* designStream("chat-drafts-owner");
      yield* owner.call(
        "/v1/chat/drafts",
        put({
          conversationId: owner.design,
          threadRootId: null,
          content: text("mine"),
        })
      );
      const teammate = yield* teammateOf(owner.owner, owner.workspaceId);
      const stranger = yield* signedIn("chat-drafts-stranger");

      const teammateList = yield* teammate.call(
        `/v1/chat/drafts?workspaceId=${owner.workspaceId}`
      );
      const strangerList = yield* stranger.call(
        `/v1/chat/drafts?workspaceId=${owner.workspaceId}`
      );
      const strangerSave = yield* stranger.call(
        "/v1/chat/drafts",
        put({
          conversationId: owner.design,
          threadRootId: null,
          content: text("theirs"),
        })
      );
      const strangerDelete = yield* stranger.call(
        `/v1/chat/drafts?conversationId=${owner.design}`,
        { method: "DELETE" }
      );

      expect([teammateList.status, teammateList.body.drafts]).toEqual([
        200,
        [],
      ]);
      expect([
        strangerList.status,
        strangerSave.status,
        strangerDelete.status,
      ]).toEqual([404, 404, 404]);
      expect(
        drafted(
          (yield* owner.call(
            `/v1/chat/drafts?workspaceId=${owner.workspaceId}`
          )).body.drafts
        )
      ).toEqual([[null, "mine"]]);
    }).pipe(Effect.scoped)
  );

  it.effect("later moves between states with counts and reminders", () =>
    Effect.gen(function* () {
      const { call, workspaceId, design, ids } =
        yield* designStream("chat-later");
      const [first, second] = ids;
      const page = (state: string) =>
        call(`/v1/chat/later?workspaceId=${workspaceId}&state=${state}`);

      const saved = yield* call(
        "/v1/chat/later",
        put({ conversationId: design, messageId: first })
      );
      yield* call(
        "/v1/chat/later",
        put({ conversationId: design, messageId: second })
      );
      expect([saved.status, saved.body.state, saved.body.remindAt]).toEqual([
        200,
        "in_progress",
        null,
      ]);
      const open = yield* page("in_progress");
      expect(later(open.body.items)).toEqual([
        [second, "in_progress", null, "Call notes attached"],
        [
          first,
          "in_progress",
          null,
          "Export script for Harbor is up. Run it against the sandbox first:\nbun run export --tenant harbor \\\n--since 2018-01-01 --format csv",
        ],
      ]);
      expect(open.body.counts).toEqual({
        in_progress: 2,
        archived: 0,
        completed: 0,
      });
      expect(
        open.body.members.map((entry: { name: string }) => entry.name).sort()
      ).toEqual(["Charlie Lamb", "Daniel Ortiz", "Maya Chen"]);

      const remindAt = "2026-11-02T09:00:00.000Z";
      yield* call(
        "/v1/chat/later",
        put({ conversationId: design, messageId: first, remindAt })
      );
      const done = yield* call(
        "/v1/chat/later",
        put({ conversationId: design, messageId: first, state: "completed" })
      );
      expect([done.body.state, done.body.remindAt]).toEqual([
        "completed",
        remindAt,
      ]);
      yield* call(
        "/v1/chat/later",
        put({ conversationId: design, messageId: second, state: "archived" })
      );
      const completed = yield* page("completed");
      expect(later(completed.body.items).map((row) => row.slice(0, 3))).toEqual(
        [[first, "completed", remindAt]]
      );
      expect(completed.body.counts).toEqual({
        in_progress: 0,
        archived: 1,
        completed: 1,
      });

      const cleared = yield* call(
        "/v1/chat/later",
        put({ conversationId: design, messageId: first, remindAt: null })
      );
      expect([cleared.body.state, cleared.body.remindAt]).toEqual([
        "completed",
        null,
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a later item outlives its deleted message and can be removed",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { call, workspaceId, design, ids } =
          yield* designStream("chat-later-gone");
        const [first] = ids;
        yield* call(
          "/v1/chat/later",
          put({ conversationId: design, messageId: first })
        );
        yield* Effect.promise(() =>
          db
            .update(chatMessage)
            .set({ deletedAt: new Date("2026-10-25T12:00:00.000Z") })
            .where(
              and(
                eq(chatMessage.conversationId, design),
                eq(chatMessage.externalId, first ?? "")
              )
            )
        );
        const list = `/v1/chat/later?workspaceId=${workspaceId}`;

        const gone = yield* call(list);
        expect(later(gone.body.items)).toEqual([
          [first, "in_progress", null, null],
        ]);
        expect(gone.body.members).toEqual([]);

        const removed = yield* call(
          `/v1/chat/later?conversationId=${design}&messageId=${first}`,
          { method: "DELETE" }
        );
        const after = yield* call(list);
        expect([removed.status, after.body.items, after.body.counts]).toEqual([
          204,
          [],
          { in_progress: 0, archived: 0, completed: 0 },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect("preferences default, merge patches and reject bad values", () =>
    Effect.gen(function* () {
      const { call } = yield* signedIn("chat-preferences");
      const initial = yield* call("/v1/chat/preferences");
      expect([initial.status, initial.body]).toEqual([
        200,
        {
          conversationWidth: "wide",
          desktopNotifications: true,
          notifyAbout: "mentions",
          threadReplies: true,
          keywords: [],
          reminderTime: "09:00",
          showPreview: true,
          density: "comfortable",
          names: "display",
          sort: "alphabetical",
          dmsTab: false,
          dmAvatars: true,
          hideMuted: false,
          homeChannel: null,
          sidebarShow: "all",
          sidebarFilter: "slack",
          sidebarSort: "slack",
          showTabs: true,
          keybindings: {},
          singleKeyShortcuts: true,
          notices: DEFAULT_NOTICE_SETTINGS,
          reactionSignals: DEFAULT_REACTION_SIGNALS,
          reactionTriggers: DEFAULT_REACTION_TRIGGERS,
          defaultAgent: null,
        },
      ]);

      yield* call(
        "/v1/chat/preferences",
        put({ density: "compact", keywords: ["harbor"] })
      );
      const merged = yield* call(
        "/v1/chat/preferences",
        put({ reminderTime: "08:30", sidebarFilter: "unreads" })
      );
      const bad = yield* call(
        "/v1/chat/preferences",
        put({ reminderTime: "25:99" })
      );
      const reread = yield* call("/v1/chat/preferences");

      expect([merged.status, bad.status]).toEqual([200, 400]);
      expect(reread.body).toEqual({
        ...initial.body,
        density: "compact",
        keywords: ["harbor"],
        reminderTime: "08:30",
        sidebarFilter: "unreads",
      });
    }).pipe(Effect.scoped)
  );
});
