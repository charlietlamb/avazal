import type { DeviceRunDraft } from "@avazal/schema/agents/devices";
import { Layer } from "effect";
import { DevicesLive } from "../../src/repositories/devices";
import { LocalRunSettingsRepositoryLive } from "../../src/repositories/local-run-settings";
import { DeviceRunsLive } from "../../src/services/device-runs";
import { AgentsTestLive } from "./agents-test-live";

export const TestLive = DeviceRunsLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(DevicesLive, LocalRunSettingsRepositoryLive).pipe(
      Layer.provideMerge(AgentsTestLive)
    )
  )
);
export const report = {
  name: "Alice's computer",
  agents: [{ harness: "claude" as const, label: "Claude Code" }],
  folders: [{ id: "project", label: "Project" }],
};
export const draft: DeviceRunDraft = {
  harness: "claude",
  folderId: "project",
  prompt: "Review the readme",
  source: { _tag: "Direct" },
  bound: false,
};
