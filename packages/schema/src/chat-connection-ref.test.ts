import { expect, test } from "bun:test";
import { activeSlackConnections } from "./chat-connection-ref";

const row = (
  id: string,
  provider: string,
  externalId: string,
  memberId: string,
  status: string
) => ({
  workspace: { id, provider, externalId, name: "ignored" },
  account: { id: "chac_1", memberId, status },
  sync: null,
});

test("keeps only active Slack accounts as connection refs", () => {
  expect(
    activeSlackConnections([
      row("chws_a", "slack", "T1", "U1", "active"),
      row("chws_b", "slack", "T2", "U2", "reauth"),
      row("chws_c", "teams", "T3", "U3", "active"),
    ])
  ).toEqual<unknown>([{ workspaceId: "chws_a", teamId: "T1", memberId: "U1" }]);
});

test("rejects rows that break the workspace contract", () => {
  expect(() =>
    activeSlackConnections([row("bad", "slack", "T1", "U1", "active")])
  ).toThrow();
});
