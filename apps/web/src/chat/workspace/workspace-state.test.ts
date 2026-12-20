import { describe, expect, test } from "bun:test";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  selectConnection,
  slackHistoryUnavailable,
  workspaceState,
} from "@/chat/workspace/workspace-state";

const connection = (
  id: string,
  overrides: {
    readonly account?: "active" | "reauth" | "revoked";
    readonly status?: "connecting" | "live" | "disconnected";
    readonly sync?: WorkspaceConnection["sync"];
  } = {}
): WorkspaceConnection => ({
  workspace: {
    id: ChatWorkspaceId.make(`chws_${id}`),
    provider: "slack",
    externalId: ExternalId.make(id),
    name: id,
    domain: null,
    iconUrl: null,
    ownAppId: null,
    historyDays: 90,
    plan: null,
    status: overrides.status ?? "live",
    statusReason: null,
    capabilities: {
      presence: "poll-one",
      typing: "avazal-only",
      readState: "write+poll",
      threadReadState: "avazal-only",
      threads: "all-conversations",
      customEmoji: true,
      scheduleSend: true,
      pins: true,
      bookmarks: true,
      canvases: true,
      lists: true,
      huddles: true,
      linkOut: { label: "Slack" },
    },
  },
  account: {
    id: ChatAccountId.make(`chac_${id}`),
    workspaceId: ChatWorkspaceId.make(`chws_${id}`),
    memberId: ExternalId.make("U1"),
    status: overrides.account ?? "active",
  },
  sync: overrides.sync ?? null,
});

describe("workspace state", () => {
  test("maps status, account and backfill progress to one state", () => {
    expect(
      [
        connection("a", { status: "connecting" }),
        connection("b", {
          sync: { conversations: 15, backfilled: 9, complete: 2 },
        }),
        connection("c", {
          sync: { conversations: 15, backfilled: 15, complete: 15 },
        }),
        connection("g", {
          sync: { conversations: 15, backfilled: 15, complete: 4 },
        }),
        connection("d", { account: "revoked" }),
        connection("e", { status: "disconnected" }),
        connection("f"),
      ].map(workspaceState)
    ).toEqual([
      "connecting",
      "syncing",
      "live",
      "importing",
      "disconnected",
      "disconnected",
      "live",
    ]);
  });

  test("distinguishes no eligible Slack history from working chat", () => {
    const live = connection("live");
    expect(workspaceState(live)).toBe("live");
    expect(slackHistoryUnavailable(live)).toBe(true);
    expect(
      slackHistoryUnavailable(connection("new", { status: "connecting" }))
    ).toBe(false);
    expect(
      slackHistoryUnavailable(
        connection("queued", {
          sync: { conversations: 1, backfilled: 0, complete: 0 },
        })
      )
    ).toBe(false);
    expect(
      slackHistoryUnavailable({
        ...live,
        workspace: { ...live.workspace, provider: "sandbox" },
      })
    ).toBe(false);
  });

  test("selects the requested workspace, else the first", () => {
    const all = [connection("a"), connection("b")];
    expect(selectConnection(all, "chws_b")?.workspace.name).toBe("b");
    expect(selectConnection(all, "chws_gone")?.workspace.name).toBe("a");
    expect(selectConnection([], undefined)).toBeNull();
  });
});
