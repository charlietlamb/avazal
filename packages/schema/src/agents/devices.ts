import { Schema } from "effect";
import { AgentDeviceId } from "./device-id";
import { RunEvent, RunState } from "./runs/events";
import { AgentRunId } from "./runs/ids";
import { RunDraft } from "./runs/run";

export const DeviceHarness = Schema.Literal("claude", "codex");
export type DeviceHarness = typeof DeviceHarness.Type;

const FolderToken = Schema.NonEmptyTrimmedString.pipe(
  Schema.pattern(/^[^/\\]+$/)
);

export const DeviceReport = Schema.Struct({
  name: Schema.NonEmptyTrimmedString,
  agents: Schema.Array(
    Schema.Struct({
      harness: DeviceHarness,
      label: Schema.NonEmptyTrimmedString,
    })
  ),
  folders: Schema.Array(Schema.Struct({ id: FolderToken, label: FolderToken })),
});
export type DeviceReport = typeof DeviceReport.Type;

export const DeviceView = Schema.Struct({
  ...DeviceReport.fields,
  id: AgentDeviceId,
  owner: Schema.Struct({ userId: Schema.String, name: Schema.String }),
  online: Schema.Boolean,
  canStart: Schema.Boolean,
});
export type DeviceView = typeof DeviceView.Type;

export const DeviceRunDraft = Schema.Struct({
  ...RunDraft.omit("connectionId", "targetId").fields,
  harness: DeviceHarness,
  folderId: Schema.String,
});
export type DeviceRunDraft = typeof DeviceRunDraft.Type;

export const ClaimedRun = Schema.Struct({
  requesterName: Schema.optional(Schema.String),
  runId: AgentRunId,
  harness: DeviceHarness,
  folderId: Schema.String,
  prompt: Schema.String,
  title: Schema.String,
});
export type ClaimedRun = typeof ClaimedRun.Type;

export const DeviceRunUpdate = Schema.Struct({
  events: Schema.Array(
    Schema.Struct({ event: RunEvent, key: Schema.NullOr(Schema.String) })
  ),
});
export type DeviceRunUpdate = typeof DeviceRunUpdate.Type;
export const DeviceRunStatus = Schema.Struct({ state: RunState });

export const deviceOnline = (lastSeen: Date, now: number) =>
  now - lastSeen.getTime() < 90_000;
