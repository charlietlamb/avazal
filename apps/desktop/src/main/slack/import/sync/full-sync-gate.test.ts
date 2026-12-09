import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChatWorkspaceWireId } from "@avazal/schema/chat/ids";
import type { SlackView } from "../../view";
import { gateFullSync } from "./full-sync-gate";
import { makeFullSyncSwitch } from "./full-sync-switch";

const view = {
  token: (teamId: string) => Promise.resolve(`token-${teamId}`),
  refresh: (teamId: string) => Promise.resolve(`refreshed-${teamId}`),
} as SlackView;

const reads = (gated: SlackView) =>
  Promise.all([gated.token("T1"), gated.refresh("T1"), gated.token("T2")]);

describe("full sync gate", () => {
  test("a team turned off gets no token until it is turned back on", async () => {
    const fullSync = makeFullSyncSwitch(
      join(mkdtempSync(join(tmpdir(), "full-sync-gate-")), "off.json")
    );
    const gated = gateFullSync(view, fullSync);
    fullSync.turnOff({
      workspaceId: ChatWorkspaceWireId.make("cw_1"),
      teamId: "T1",
    });
    expect(await reads(gated)).toEqual([null, null, "token-T2"]);
    fullSync.turnOn("T1");
    expect(await reads(gated)).toEqual([
      "token-T1",
      "refreshed-T1",
      "token-T2",
    ]);
  });
});
