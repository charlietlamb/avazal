import { expect } from "bun:test";
import { ChatSidebarSections } from "@avazal/chat/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatSidebarSection,
  chatSidebarSectionItem,
} from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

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
            type: "standard",
            name: "Launch",
            position: 1,
          },
          { ...base, id: "chss_stars", type: "stars", name: null, position: 0 },
          {
            ...base,
            id: "chss_channels",
            type: "channels",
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
    "a Slack snapshot seeds the sidebar once, and reset re-seeds from the latest",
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
          unchanged: afterAgain,
          reset: reset.body,
          afterReset,
        }).toEqual({
          resetBefore: [422, "ChatRejected"],
          wrongUser: [422, "ChatRejected"],
          seeded: { seeded: true, sections: 4, placed: 2, skipped: 1 },
          afterSeed: [
            ["stars", null, [conversationOf(dm)]],
            ["standard", "Launch", [conversationOf(SLACK.general)]],
            ["channels", null, []],
            ["direct_messages", null, []],
          ],
          again: { seeded: false, sections: 0, placed: 0, skipped: 0 },
          unchanged: afterSeed,
          reset: { seeded: true, sections: 3, placed: 1, skipped: 0 },
          afterReset: [
            ["standard", "Later", [conversationOf(dm)]],
            ["channels", null, []],
            ["direct_messages", null, []],
          ],
        });
      }).pipe(Effect.scoped)
  );
});
