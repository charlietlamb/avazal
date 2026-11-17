import { expect, test } from "bun:test";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import type { DeviceView } from "@avazal/schema/agents/devices";
import { choiceOf, remembered, selectedChoice } from "./agent-choices";
import { deviceOptions } from "./device-options";

const device: DeviceView = {
  id: AgentDeviceId.make("adev_sam"),
  name: "Sam's Mac",
  owner: { userId: "sam", name: "Sam Smith" },
  online: false,
  canStart: true,
  agents: [
    { harness: "claude", label: "Claude Code" },
    { harness: "codex", label: "Codex" },
  ],
  folders: [
    { id: "f1", label: "Avazal" },
    { id: "f2", label: "Other" },
  ],
};

test("device choices include offline queues with owner labels and separate harnesses", () => {
  const options = deviceOptions([device], "sam");
  expect(options.map(({ name }) => name)).toEqual([
    "This computer · Claude Code",
    "This computer · Codex",
  ]);
  expect(options[0]?.kind === "device" && options[0].online).toBe(false);
  expect(deviceOptions([device], "bob")[0]?.name).toBe(
    "Sam's computer · Claude Code"
  );
  expect(new Set(options.map(({ id }) => id)).size).toBe(2);
});

test("device choices remember folders without masquerading as credentials", () => {
  const options = deviceOptions([device], "bob");
  const first = options[0];
  const second = options[1];
  if (first === undefined || second === undefined) {
    throw new Error("Missing device choices");
  }
  const pick = choiceOf(second, "f2").pick;
  const picks = remembered([choiceOf(first, "f1").pick], pick);
  expect(selectedChoice(options, picks)?.pick).toEqual({
    deviceId: device.id,
    harness: "codex",
    folderId: "f2",
  });
  expect(picks).toHaveLength(2);
  expect(choiceOf(second, "removed").target?.id).toBe("f1");
});

test("does not offer disallowed or unconfigured computers", () => {
  expect(deviceOptions([], "sam")).toEqual([]);
  expect(deviceOptions([{ ...device, canStart: false }], "sam")).toEqual([]);
  expect(deviceOptions([{ ...device, agents: [] }], "sam")).toEqual([]);
  expect(deviceOptions([{ ...device, folders: [] }], "sam")).toEqual([]);
});
