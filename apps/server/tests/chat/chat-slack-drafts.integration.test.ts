import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

const SLACK_EDIT = "2026-11-01T10:00:00.000Z";
const LATER_SLACK_EDIT = "2026-11-01T11:00:00.000Z";
const BEFORE = "2026-01-01T00:00:00.000Z";
const AFTER = "2099-01-01T00:00:00.000Z";
const ROOT = "1700000000.000100";

const text = (value: string) => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

interface Listed {
  readonly content: {
    readonly blocks: readonly {
      readonly inlines: readonly { readonly text: string }[];
    }[];
  };
  readonly source: string;
  readonly threadRootId: string | null;
}

it.live(ChatApiHarness, 180_000)("slack drafts import", (it) => {
  it.effect(
    "takes newer Slack drafts, keeps newer local edits and Avazal-only drafts, rejects other accounts",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-slack-drafts");
        const general = conversationOf(SLACK.general);
        const put = (body: unknown) =>
          call(`/v1/chat/workspaces/${workspaceId}/slack-drafts`, {
            method: "PUT",
            body: JSON.stringify(body),
          });
        const item = (
          value: string,
          updatedAt: string,
          threadRootId: string | null = null
        ) => ({
          conversationId: SLACK.general,
          threadRootId,
          content: text(value),
          updatedAt,
        });
        const listed = () =>
          Effect.map(
            call(`/v1/chat/drafts?${new URLSearchParams({ workspaceId })}`),
            (response) =>
              (response.body.drafts as Listed[])
                .map((draft) => [
                  draft.threadRootId,
                  draft.content.blocks[0]?.inlines[0]?.text,
                  draft.source,
                ])
                .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
          );

        const local = yield* call("/v1/chat/drafts", {
          method: "PUT",
          body: JSON.stringify({
            conversationId: general,
            threadRootId: ROOT,
            content: text("avazal only"),
          }),
        });
        const snapshot = {
          memberId,
          readAt: SLACK_EDIT,
          drafts: [
            item("older duplicate", BEFORE),
            item("from slack", SLACK_EDIT),
            { ...item("unknown", SLACK_EDIT), conversationId: "C0UNKNOWN" },
            item("   ", SLACK_EDIT, "1700000000.000200"),
          ],
        };
        const wrongUser = yield* put({ ...snapshot, memberId: "U0SOMEONE" });
        const imported = yield* put(snapshot);
        const afterImport = yield* listed();
        const repeat = yield* put(snapshot);
        const newer = yield* put({
          ...snapshot,
          drafts: [item("edited in slack", LATER_SLACK_EDIT)],
        });
        const afterNewer = yield* listed();

        /* An edit in Avazal after Slack's write wins over a stale Slack copy. */
        yield* call("/v1/chat/drafts", {
          method: "PUT",
          body: JSON.stringify({
            conversationId: general,
            threadRootId: null,
            content: text("edited in avazal"),
            source: "slack",
          }),
        });
        const stale = yield* put({
          ...snapshot,
          drafts: [item("edited in slack", LATER_SLACK_EDIT)],
        });
        const afterStale = yield* listed();
        const goneBeforeEdit = yield* put({
          memberId,
          readAt: BEFORE,
          drafts: [],
        });
        const afterGoneBeforeEdit = yield* listed();
        const gone = yield* put({ memberId, readAt: AFTER, drafts: [] });
        const afterGone = yield* listed();

        expect({
          local: local.status,
          wrongUser: [wrongUser.status, wrongUser.body._tag],
          imported: [imported.status, imported.body],
          afterImport,
          repeat: repeat.body,
          newer: newer.body,
          afterNewer,
          stale: stale.body,
          afterStale,
          goneBeforeEdit: goneBeforeEdit.body,
          afterGoneBeforeEdit,
          gone: gone.body,
          afterGone,
        }).toEqual({
          local: 200,
          wrongUser: [422, "ChatRejected"],
          imported: [200, { saved: 1, kept: 0, removed: 0, skipped: 2 }],
          afterImport: [
            [ROOT, "avazal only", "avazal"],
            [null, "from slack", "slack"],
          ],
          repeat: { saved: 0, kept: 1, removed: 0, skipped: 2 },
          newer: { saved: 1, kept: 0, removed: 0, skipped: 0 },
          afterNewer: [
            [ROOT, "avazal only", "avazal"],
            [null, "edited in slack", "slack"],
          ],
          stale: { saved: 0, kept: 1, removed: 0, skipped: 0 },
          afterStale: [
            [ROOT, "avazal only", "avazal"],
            [null, "edited in avazal", "slack"],
          ],
          goneBeforeEdit: { saved: 0, kept: 0, removed: 0, skipped: 0 },
          afterGoneBeforeEdit: [
            [ROOT, "avazal only", "avazal"],
            [null, "edited in avazal", "slack"],
          ],
          gone: { saved: 0, kept: 0, removed: 1, skipped: 0 },
          afterGone: [[ROOT, "avazal only", "avazal"]],
        });
      }).pipe(Effect.scoped)
  );
});
