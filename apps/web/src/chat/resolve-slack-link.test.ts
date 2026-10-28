import { expect, test } from "bun:test";
import { chatBoard } from "@avazal/testing/chat-boards";
import { QueryClient } from "@tanstack/react-query";
import { sidebarQuery, workspacesQuery } from "@/chat/chat-queries";
import { resolveSlackLink } from "@/chat/resolve-slack-link";
import {
  fixtureConnection,
  fixtureMembers,
  fixtureRow,
} from "@/components/dev/chat-fixture-board";

test("connected Slack channels resolve locally and unavailable targets fall back", async () => {
  const board = chatBoard(new Date("2026-10-28T12:00:00Z"));
  const connection = fixtureConnection(board, "live");
  const rows = board.conversations.map((entry) => fixtureRow(entry, board.me));
  const row = rows[0];
  expect(row).toBeDefined();
  if (!row) {
    return;
  }
  const client = new QueryClient();
  client.setQueryData(workspacesQuery.queryKey, [connection]);
  client.setQueryData(sidebarQuery(connection.workspace.id).queryKey, {
    workspace: connection.workspace,
    rows,
    members: fixtureMembers(board),
    orgs: [],
  });
  try {
    const base = `https://app.slack.com/client/${connection.workspace.externalId}`;
    expect(
      await resolveSlackLink(client, `${base}/${row.conversation.externalId}`)
    ).toMatchObject({
      workspace: connection.workspace.id,
      conversation: row.conversation.id,
    });
    const permalink = `https://${connection.workspace.domain}.slack.com/archives/${row.conversation.externalId}/p1720000000123456`;
    expect(await resolveSlackLink(client, permalink)).toMatchObject({
      message: "1720000000.123456",
    });
    expect((await resolveSlackLink(client, permalink))?.thread).toBeUndefined();
    expect(
      await resolveSlackLink(client, `${permalink}?thread_ts=1710000000.000001`)
    ).toMatchObject({
      message: "1720000000.123456",
      thread: "1710000000.000001",
    });
    expect(await resolveSlackLink(client, `${base}/C_UNKNOWN`)).toBeNull();
    expect(
      await resolveSlackLink(
        client,
        "https://app.slack.com/client/T_UNKNOWN/C_UNKNOWN"
      )
    ).toBeNull();
    expect(await resolveSlackLink(client, "https://example.com")).toBeNull();
  } finally {
    client.clear();
  }
});
