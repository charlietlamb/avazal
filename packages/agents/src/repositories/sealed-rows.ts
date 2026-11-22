import { orgScope } from "@avazal/crypto/scopes/scope";
import {
  type AnySealedTable,
  sealedTable,
} from "@avazal/crypto/sealing/sealed-table";
import {
  agentAsk,
  agentCredential,
  agentRun,
  agentRunEvent,
} from "@avazal/db/schema";
import { AskAnswer } from "@avazal/schema/agents/runs/decisions-api";
import { AskAction, RunEvent } from "@avazal/schema/agents/runs/events";
import { RunSource } from "@avazal/schema/agents/runs/run";
import { AskInput } from "@avazal/schema/public/runs";
import { Schema } from "effect";

export const SealedCredentials = sealedTable(agentCredential, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { secret: Schema.String },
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
  SealedCredentials,
  SealedRuns,
  SealedRunEvents,
  SealedAsks,
];
