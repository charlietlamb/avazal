import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { InboxDetailBody } from "@/ledger/features/inbox/inbox-detail-body";
import { composeInboxDetail } from "@/ledger/queries/compose-inbox-detail";
import { inboxKeys } from "@/ledger/queries/inbox-queries";

const WORKSPACE_RUN = "https://workspace.test/w/agents?run=arun_example";

const detailMarkup = (approval: boolean) => {
  const view = composeInboxDetail(
    {
      item: {
        ask: "ask_approval",
        asker: { actor: "avazal:service:workspace", name: "Workspace" },
        kind: "decide",
        lastAskedAt: "2026-12-08T10:00:00.000Z",
        openUrl: approval
          ? WORKSPACE_RUN
          : "https://github.com/avazal/core/pull/1",
        place: approval
          ? { source: "generic", name: "Workspace" }
          : { source: "github", name: "avazal/core" },
        reason: approval ? "approval" : "review",
        shownAs: "decide",
        stage: "needsYou",
        title: approval ? "Workspace approval" : "Review pull request",
        unread: false,
      },
      files: [],
      thread: [],
    },
    undefined,
    new Map()
  );
  const client = new QueryClient();
  client.setQueryData(inboxKeys.detail(view.item.ask), view);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <InboxDetailBody ask={view.item.ask} />
    </QueryClientProvider>
  );
};

test("Workspace approvals open the run without Ledger mark controls", () => {
  const html = detailMarkup(true);
  expect(html).toContain(`href="${WORKSPACE_RUN}"`);
  expect(html).toContain("Open in Workspace");
  expect(html).not.toContain("Open in Slack");
  expect(html).not.toContain("Snooze or mark");
  expect(html).not.toContain(">Done<");
  expect(html).not.toContain("Left your inbox");
});

test("routine reviews retain their source link and Ledger marks", () => {
  const html = detailMarkup(false);
  expect(html).toContain("Open on GitHub");
  expect(html).toContain("Snooze or mark");
  expect(html).toContain(">Done<");
});
