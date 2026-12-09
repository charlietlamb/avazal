import { describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChatWorkspaceWireId } from "@avazal/schema/chat/ids";
import { makeFullSyncSwitch } from "./full-sync-switch";

const freshFile = () =>
  join(mkdtempSync(join(tmpdir(), "full-sync-")), "off.json");

describe("full sync switch", () => {
  test("turning a workspace off survives a restart until it is turned on", () => {
    const file = freshFile();
    makeFullSyncSwitch(file).turnOff({
      workspaceId: ChatWorkspaceWireId.make("cw_1"),
      teamId: "T1",
    });
    const restarted = makeFullSyncSwitch(file);
    expect([restarted.offTeam("T1"), restarted.offWorkspaces()]).toEqual([
      true,
      [ChatWorkspaceWireId.make("cw_1")],
    ]);
    restarted.turnOn("T1");
    expect(makeFullSyncSwitch(file).offTeam("T1")).toBe(false);
  });

  test("only the workspace turned off is off", () => {
    const sync = makeFullSyncSwitch(freshFile());
    sync.turnOff({
      workspaceId: ChatWorkspaceWireId.make("cw_1"),
      teamId: "T1",
    });
    expect([sync.offTeam("T1"), sync.offTeam("T2")]).toEqual([true, false]);
  });

  test("a missing or corrupt file means everything is on", () => {
    const file = freshFile();
    expect(makeFullSyncSwitch(file).offWorkspaces()).toEqual([]);
    writeFileSync(file, "{not json");
    expect(makeFullSyncSwitch(file).offWorkspaces()).toEqual([]);
  });

  test("a bad entry is dropped without turning the others back on", () => {
    const file = freshFile();
    writeFileSync(
      file,
      JSON.stringify([{ workspaceId: "cw_1", teamId: "T1" }, { teamId: 7 }])
    );
    expect(makeFullSyncSwitch(file).offWorkspaces()).toEqual([
      ChatWorkspaceWireId.make("cw_1"),
    ]);
  });

  test("a failed save is logged and the switch keeps working", () => {
    const logged = spyOn(console, "error").mockImplementation(() => undefined);
    const sync = makeFullSyncSwitch(join(freshFile(), "missing", "off.json"));
    sync.turnOff({
      workspaceId: ChatWorkspaceWireId.make("cw_1"),
      teamId: "T1",
    });
    expect([sync.offTeam("T1"), logged.mock.calls.length]).toEqual([true, 1]);
    logged.mockRestore();
  });
});
