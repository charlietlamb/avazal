import { orgScope } from "@avazal/crypto/scopes/scope";
import {
  type AnySealedTable,
  sealedTable,
} from "@avazal/crypto/sealing/sealed-table";
import {
  agentAsk,
  agentConnection,
  agentOAuthState,
  agentRun,
  agentRunEvent,
} from "@avazal/db/schema";
import { SealedSecret } from "@avazal/schema/agents/connections/secret";
import { AskAnswer } from "@avazal/schema/agents/runs/decisions-api";
import { AskAction, RunEvent } from "@avazal/schema/agents/runs/events";
import { RunSource } from "@avazal/schema/agents/runs/run";
import { AskInput } from "@avazal/schema/public/runs";
import { Schema } from "effect";

export const SealedConnections = sealedTable(agentConnection, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  sealedAs: "agent_credentials",
  cells: { secret: SealedSecret },
});

export const SealedOAuthStates = sealedTable(agentOAuthState, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { verifier: Schema.Redacted(Schema.String) },
});

export const SealedRuns = sealedTable(agentRun, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { title: Schema.String, source: RunSource },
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

export const AgentsSealedTables: readonly AnySealedTable[] = [
  SealedConnections,
  SealedOAuthStates,
  SealedRuns,
  SealedRunEvents,
  SealedAsks,
];
