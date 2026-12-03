import { expect } from "bun:test";
import {
  ChatSidebarImports,
  ChatSidebarSections,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatEvent,
  chatMembership,
  chatSidebarImport,
  chatSidebarSection,
  chatSidebarSectionItem,
} from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, SLACK } from "../chat-write-harness";

interface SectionBody {
  readonly conversationIds: readonly string[];
  readonly name: string | null;
  readonly type: string;
}

it.live(ChatApiHarness, 180_000)("chat sidebar sections", (it) => {
  it.effect(
    "the sidebar returns the default sections, then the stored ones in order",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const sealed = yield* SealedTables;
        const { call, conversationOf, organizationId, workspaceId } =
          yield* connectSlack("chat-sidebar-sections", "all");
        const sidebarPath = `/v1/chat/sidebar?workspaceId=${workspaceId}`;
        const sectionsOf = () =>
          Effect.map(call(sidebarPath), (response) =>
            (response.body.sections as readonly SectionBody[]).map(
              (section) => [section.type, section.name, section.conversationIds]
            )
          );

        const before = yield* sectionsOf();

        const [account] = yield* Effect.promise(() =>
          db
            .select({ id: chatAccount.id })
            .from(chatAccount)
            .where(eq(chatAccount.workspaceId, workspaceId))
        );
        if (account === undefined) {
          return yield* Effect.dieMessage("no chat account");
        }
        const at = new Date("2026-11-01T00:00:00Z");
        const base = {
          accountId: account.id,
          organizationId,
          workspaceId,
          externalId: null,
          emoji: null,
          collapsed: false,
          createdAt: at,
          updatedAt: at,
        };
        const rows = yield* sealed.seal(ChatSidebarSections, [
          {
            ...base,
            id: "chss_launch",
            type: "standard" as const,
            name: "Launch",
            position: 1,
          },
          {
            ...base,
            id: "chss_stars",
            type: "stars" as const,
            name: null,
            position: 0,
          },
          {
            ...base,
            id: "chss_channels",
            type: "channels" as const,
            name: null,
            position: 2,
          },
        ]);
        yield* Effect.promise(() => db.insert(chatSidebarSection).values(rows));
        yield* Effect.promise(() =>
          db.insert(chatSidebarSectionItem).values({
            accountId: account.id,
            organizationId,
            sectionId: "chss_launch",
            conversationId: conversationOf(SLACK.general),
          })
        );

        expect({ before, after: yield* sectionsOf() }).toEqual({
          before: [
            ["channels", null, []],
            ["slack_connect", null, []],
            ["direct_messages", null, []],
          ],
          after: [
            ["stars", null, []],
            ["standard", "Launch", [conversationOf(SLACK.general)]],
            ["channels", null, []],
          ],
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a Slack snapshot seeds the sidebar, later snapshots update untouched sections, and reset re-seeds from the latest",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, dm, memberId, workspaceId } =
          yield* connectSlack("chat-sidebar-seed", "all");
        const importPath = `/v1/chat/workspaces/${workspaceId}/sidebar-import`;
        const sidebarPath = `/v1/chat/sidebar?workspaceId=${workspaceId}`;
        const put = (body: unknown) =>
          call(importPath, { method: "PUT", body: JSON.stringify(body) });
        const sectionsOf = () =>
          Effect.map(call(sidebarPath), (response) =>
            (response.body.sections as readonly SectionBody[]).map(
              (section) => [section.type, section.name, section.conversationIds]
            )
          );
        const slackSection = (
          externalId: string,
          type: string,
          conversationIds: readonly string[],
          name: string | null = null
        ) => ({ externalId, type, name, emoji: null, conversationIds });
        const first = {
          memberId,
          lastUpdated: 100,
          sections: [
            slackSection("S1", "stars", [dm]),
            slackSection(
              "S2",
              "standard",
              [SLACK.general, "C0UNKNOWN"],
              "Launch"
            ),
            slackSection("S3", "channels", []),
          ],
        };
        const second = {
          memberId,
          lastUpdated: 200,
          sections: [slackSection("S4", "standard", [dm], "Later")],
        };

        const resetBefore = yield* call(`${importPath}/reset`, {
          method: "POST",
        });
        const wrongUser = yield* put({ ...first, memberId: "U0SOMEONE" });
        const seeded = yield* put(first);
        const afterSeed = yield* sectionsOf();
        const again = yield* put(second);
        const afterAgain = yield* sectionsOf();
        const reset = yield* call(`${importPath}/reset`, { method: "POST" });
        const afterReset = yield* sectionsOf();

        expect({
          resetBefore: [resetBefore.status, resetBefore.body._tag],
          wrongUser: [wrongUser.status, wrongUser.body._tag],
          seeded: seeded.body,
          afterSeed,
          again: again.body,
          followed: afterAgain,
          reset: reset.body,
          afterReset,
        }).toEqual({
          resetBefore: [422, "ChatRejected"],
          wrongUser: [422, "ChatRejected"],
          seeded: { seeded: true, sections: 5, placed: 2, skipped: 1 },
          afterSeed: [
            ["stars", null, [conversationOf(dm)]],
            ["standard", "Launch", [conversationOf(SLACK.general)]],
            ["channels", null, []],
            ["slack_connect", null, []],
            ["direct_messages", null, []],
          ],
          again: { seeded: true, sections: 4, placed: 1, skipped: 0 },
          followed: [
            ["standard", "Later", [conversationOf(dm)]],
            ["channels", null, []],
            ["slack_connect", null, []],
            ["direct_messages", null, []],
          ],
          reset: { seeded: true, sections: 4, placed: 1, skipped: 0 },
          afterReset: [
            ["standard", "Later", [conversationOf(dm)]],
            ["channels", null, []],
            ["slack_connect", null, []],
            ["direct_messages", null, []],
          ],
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "edits keep one section per conversation and survive a reload",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, dm, workspaceId } = yield* connectSlack(
          "chat-sidebar-edit",
          "all"
        );
        const editPath = `/v1/chat/workspaces/${workspaceId}/sidebar-sections`;
        const sidebarPath = `/v1/chat/sidebar?workspaceId=${workspaceId}`;
        const edit = (body: unknown) =>
          call(editPath, { method: "PATCH", body: JSON.stringify(body) });
        const general = conversationOf(SLACK.general);
        const direct = conversationOf(dm);

        const created = yield* edit({
          _tag: "Create",
          name: "  Launch ",
          conversationId: general,
        });
        const sections = created.body as readonly (SectionBody & {
          readonly id: string;
        })[];
        const launch = sections[0]?.id ?? "";
        const directSection = sections[3]?.id ?? "";
        yield* edit({ _tag: "Place", conversationId: direct, target: launch });
        yield* edit({ _tag: "Place", conversationId: direct, target: "stars" });
        yield* edit({
          _tag: "Collapse",
          sectionId: directSection,
          collapsed: true,
        });
        yield* edit({ _tag: "Rename", sectionId: launch, name: "Ship" });
        const unknownSection = yield* edit({
          _tag: "Delete",
          sectionId: "chss_nope",
        });
        const foreign = yield* edit({
          _tag: "Place",
          conversationId: "chcv_someone_else",
          target: "home",
        });
        const reloaded = yield* call(sidebarPath);

        expect({
          created: created.status,
          ids: sections.map((section) => section.id.startsWith("chss_")),
          pendingLeft: sections.some((section) =>
            [
              "chss_pending",
              "chss_channels",
              "chss_slack_connect",
              "chss_direct_messages",
            ].includes(section.id)
          ),
          unknownSection: unknownSection.status,
          foreign: foreign.status,
          after: (
            reloaded.body.sections as readonly (SectionBody & {
              readonly collapsed: boolean;
            })[]
          ).map((section) => [
            section.type,
            section.name,
            section.collapsed,
            section.conversationIds,
          ]),
        }).toEqual({
          created: 200,
          ids: [true, true, true, true],
          pendingLeft: false,
          unknownSection: 404,
          foreign: 404,
          after: [
            ["stars", null, false, [direct]],
            ["standard", "Ship", false, [general]],
            ["channels", null, false, []],
            ["slack_connect", null, false, []],
            ["direct_messages", null, true, []],
          ],
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the latest snapshot's Slack filter and activity reach the sidebar, even with the same sections",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-sidebar-filter", "all");
        const importPath = `/v1/chat/workspaces/${workspaceId}/sidebar-import`;
        const put = (body: unknown) =>
          call(importPath, { method: "PUT", body: JSON.stringify(body) });
        const sidebar = () =>
          Effect.map(
            call(`/v1/chat/sidebar?workspaceId=${workspaceId}`),
            (response) => ({
              slackSidebar: response.body.slackSidebar,
              slackNotifications: response.body.slackNotifications,
              activeAt: (
                response.body.rows as readonly {
                  activeAt: string | null;
                  conversation: { id: string };
                }[]
              ).find(
                (row) => row.conversation.id === conversationOf(SLACK.general)
              )?.activeAt,
            })
          );
        const older = { memberId, lastUpdated: 100, sections: [] };
        const latestAt = "2030-01-01T00:00:00.000Z";

        yield* put(older);
        const withoutFilter = yield* sidebar();
        yield* put({
          ...older,
          prefs: { filter: "unreads", hideMuted: true },
          activity: [{ conversationId: SLACK.general, latestAt }],
          notifications: {
            notifyAbout: "mentions",
            threadReplies: true,
            keywords: [],
            channels: [],
          },
        });
        const withFilter = yield* sidebar();
        yield* put(older);
        const afterPartial = yield* sidebar();
        yield* put({
          ...older,
          prefs: { filter: "all", hideMuted: false },
          activity: [],
        });
        const afterReset = yield* sidebar();

        expect(withoutFilter.slackSidebar).toBeNull();
        expect(withoutFilter.slackNotifications).toBe(false);
        expect(withFilter).toEqual({
          slackSidebar: { filter: "unreads", hideMuted: true },
          slackNotifications: true,
          activeAt: latestAt,
        });
        expect(afterPartial).toEqual(withFilter);
        expect(afterReset).toEqual({
          slackSidebar: { filter: "all", hideMuted: false },
          slackNotifications: true,
          activeAt: withoutFilter.activeAt,
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "Slack's muted channels mute those memberships and unmute the rest",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { call, conversationOf, dm, memberId, workspaceId } =
          yield* connectSlack("chat-sidebar-muted", "all");
        const put = (body: unknown) =>
          call(`/v1/chat/workspaces/${workspaceId}/sidebar-import`, {
            method: "PUT",
            body: JSON.stringify(body),
          });
        const mutedRows = () =>
          Effect.map(
            Effect.promise(() =>
              db
                .select({
                  conversationId: chatMembership.conversationId,
                  muted: chatMembership.muted,
                })
                .from(chatMembership)
                .where(eq(chatMembership.muted, true))
            ),
            (rows) => rows.map((row) => row.conversationId).toSorted()
          );
        const written = Effect.promise(async () => ({
          events: await db.$count(
            chatEvent,
            eq(chatEvent.workspaceId, workspaceId)
          ),
          versions: [
            ...(await db
              .select({ version: sql<string>`${chatMembership}.xmin::text` })
              .from(chatMembership)),
            ...(await db
              .select({ version: sql<string>`${chatSidebarImport}.xmin::text` })
              .from(chatSidebarImport)),
          ].map((row) => row.version),
        }));
        const base = { memberId, lastUpdated: 1, sections: [] };
        const snapshot = { ...base, muted: [SLACK.general, dm, "C0UNKNOWN"] };

        yield* put(snapshot);
        const both = yield* mutedRows();
        const settled = yield* written;
        yield* put(snapshot);
        const repeated = yield* written;
        yield* put({ ...base, muted: [dm] });
        const one = yield* mutedRows();
        yield* put(base);
        const untouched = yield* mutedRows();
        yield* put({ ...base, muted: [] });
        const none = yield* mutedRows();

        expect({ both, repeated, one, untouched, none }).toEqual({
          both: [conversationOf(SLACK.general), conversationOf(dm)].toSorted(),
          repeated: settled,
          one: [conversationOf(dm)],
          untouched: [conversationOf(dm)],
          none: [],
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "overlapping Slack snapshots retain partial settings and deduplicate replays",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const sealed = yield* SealedTables;
        const { call, memberId, workspaceId } = yield* connectSlack(
          "chat-sidebar-notification-race",
          "all"
        );
        const path = `/v1/chat/workspaces/${workspaceId}/sidebar-import`;
        const changes = [
          { desktopPush: false },
          { threadReplies: true },
          { notifyAbout: "all" },
          { groupDmNotifyAbout: "mentions" },
          { keywords: ["outage"] },
        ];
        const results = yield* Effect.forEach(
          changes,
          (notifications) =>
            call(path, {
              method: "PUT",
              body: JSON.stringify({
                memberId,
                lastUpdated: 1,
                sections: [],
                notifications,
              }),
            }),
          { concurrency: "unbounded" }
        );
        expect(results.map(({ status }) => status)).toEqual([
          200, 200, 200, 200, 200,
        ]);
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(chatSidebarImport)
            .where(eq(chatSidebarImport.workspaceId, workspaceId))
        );
        const [row] = yield* sealed.open(ChatSidebarImports, rows);
        expect(row?.snapshot.notifications).toEqual(
          Object.assign({}, ...changes)
        );

        const sidebarEvents = Effect.promise(() =>
          db.$count(
            chatEvent,
            and(
              eq(chatEvent.workspaceId, workspaceId),
              eq(chatEvent.type, "sidebar.changed")
            )
          )
        );
        const before = yield* sidebarEvents;
        const replays = yield* Effect.forEach(
          changes,
          () =>
            call(path, {
              method: "PUT",
              body: JSON.stringify({
                memberId,
                lastUpdated: 2,
                sections: [],
              }),
            }),
          { concurrency: "unbounded" }
        );
        expect(replays.map(({ status }) => status)).toEqual([
          200, 200, 200, 200, 200,
        ]);
        expect(yield* sidebarEvents).toBe(before + 1);
      }).pipe(Effect.scoped)
  );

  it.effect("concurrent edits each land", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* connectSlack(
        "chat-sidebar-race",
        "all"
      );
      const names = ["One", "Two", "Three", "Four", "Five"];
      const statuses = yield* Effect.forEach(
        names,
        (name) =>
          Effect.map(
            call(`/v1/chat/workspaces/${workspaceId}/sidebar-sections`, {
              method: "PATCH",
              body: JSON.stringify({
                _tag: "Create",
                name,
                conversationId: null,
              }),
            }),
            (response) => response.status
          ),
        { concurrency: "unbounded" }
      );
      const reloaded = yield* call(
        `/v1/chat/sidebar?workspaceId=${workspaceId}`
      );
      const created = (reloaded.body.sections as readonly SectionBody[])
        .filter((section) => section.type === "standard")
        .map((section) => section.name)
        .toSorted();

      expect({ statuses, created }).toEqual({
        statuses: names.map(() => 200),
        created: [...names].sort(),
      });
    }).pipe(Effect.scoped)
  );
});
