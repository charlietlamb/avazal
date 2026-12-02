import { orgScope } from "@avazal/crypto/scopes/scope";
import {
  type AnySealedTable,
  sealedTable,
} from "@avazal/crypto/sealing/sealed-table";
import {
  agentArtifact,
  agentAsk,
  agentConnection,
  agentDeviceCommand,
  agentOAuthState,
  agentRun,
  agentRunEvent,
} from "@avazal/db/schema";
import { SealedSecret } from "@avazal/schema/agents/connections/secret";
import { DeviceCommandPayload } from "@avazal/schema/agents/devices/device-command";
import { ArtifactItem } from "@avazal/schema/agents/runs/artifacts";
import { AskAnswer } from "@avazal/schema/agents/runs/decisions-api";
import { AskAction, RunEvent } from "@avazal/schema/agents/runs/events";
import { RunOutcome, RunSource } from "@avazal/schema/agents/runs/run";
import { GitHubNativeInput } from "@avazal/schema/ambient/triggers/native-github";
import {
  SlackNativeInput,
  SlackResult,
} from "@avazal/schema/ambient/triggers/native-slack";
import { AskInput } from "@avazal/schema/public/run-ask";
import { Schema } from "effect";

export const SealedConnections = sealedTable(agentConnection, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  sealedAs: "agent_credentials",
  cells: { secret: SealedSecret },
});

export const SealedDeviceCommands = sealedTable(agentDeviceCommand, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { payload: DeviceCommandPayload },
});

export const SealedOAuthStates = sealedTable(agentOAuthState, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { verifier: Schema.Redacted(Schema.String) },
});

export const SealedRuns = sealedTable(agentRun, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: {
    title: Schema.String,
    source: RunSource,
    outcome: Schema.NullOr(RunOutcome),
    nativeInput: Schema.NullOr(
      Schema.Union(SlackNativeInput, GitHubNativeInput)
    ),
    nativeResult: Schema.NullOr(SlackResult),
  },
});

export const SealedRunEvents = sealedTable(agentRunEvent, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { event: RunEvent },
});

export const SealedAsks = sealedTable(agentAsk, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: {
    question: AskInput.omit("action"),
    action: AskAction,
    answer: AskAnswer,
  },
});

export const SealedArtifacts = sealedTable(agentArtifact, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { title: Schema.String, items: Schema.Array(ArtifactItem) },
});

export const AgentsSealedTables: readonly AnySealedTable[] = [
  SealedArtifacts,
  SealedConnections,
  SealedDeviceCommands,
  SealedOAuthStates,
  SealedRuns,
  SealedRunEvents,
  SealedAsks,
];
