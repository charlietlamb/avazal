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
});
