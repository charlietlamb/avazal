import { HttpApiGroup } from "@effect/platform";
import {
  LedgerTrigger,
  LedgerTriggerDraft,
  TriggerEvents,
  TriggerRef,
  Triggers,
  TriggerUpdate,
} from "../../schema/trigger";
import {
  RunNotFound,
  RunNotRetryable,
  TriggerNotFound,
  TriggerQuotaReached,
  TriggerUnsupported,
} from "../../schema/trigger-errors";
import {
  PastMatches,
  Run,
  RunRef,
  Runs,
  RunsQuery,
  TriggerPreviewInput,
} from "../../schema/trigger-runs";
import { operation } from "../operation";

const OWN =
  "Triggers are personal: each one DMs its owner on Slack from the Avazal bot when it fires.";

const read = <const R extends string, const A extends string>(
  resource: R,
  action: A,
  summary: string,
  description: string
) =>
  operation(resource, action, {
    summary,
    description: `${description} ${OWN}`,
    scope: "ledger:read",
    risk: "read",
  });

const write = <const R extends string, const A extends string>(
  resource: R,
  action: A,
  summary: string,
  description: string
) =>
  operation(resource, action, {
    summary,
    description: `${description} ${OWN}`,
    scope: "triggers:write",
    risk: "inApp",
  });

export class TriggersApi extends HttpApiGroup.make("triggers")
  .add(
    read(
      "triggers",
      "events",
      "List trigger events",
      "The events a trigger can start on, each with its label, the ledger event types it covers, the conditions it supports and whether it is `ready`."
    ).addSuccess(TriggerEvents)
  )
  .add(
    read(
      "triggers",
      "list",
      "List your triggers",
      "Your triggers, newest first."
    ).addSuccess(Triggers)
  )
  .add(
    read("triggers", "get", "Get a trigger", "One of your triggers.")
      .setPayload(TriggerRef)
      .addSuccess(LedgerTrigger)
      .addError(TriggerNotFound)
  )
  .add(
    read(
      "triggers",
      "preview",
      "Preview a trigger",
      "The chains a trigger with this `when` would have fired for in the last 14 days, newest first, at most 50. Writes nothing."
    )
      .setPayload(TriggerPreviewInput)
      .addSuccess(PastMatches)
      .addError(TriggerUnsupported)
  )
  .add(
    write(
      "triggers",
      "create",
      "Create a trigger",
      "Saves a trigger, on. It fires once per chain for events from now on, never for past ones. Events or conditions the Ledger can't evaluate yet are refused with a hint."
    )
      .setPayload(LedgerTriggerDraft)
      .addSuccess(LedgerTrigger)
      .addError(TriggerUnsupported)
      .addError(TriggerQuotaReached)
  )
  .add(
    write(
      "triggers",
      "update",
      "Update a trigger",
      "Replace a trigger's draft, turn it on or off, or both. Turning it on starts from now."
    )
      .setPayload(TriggerUpdate)
      .addSuccess(LedgerTrigger)
      .addError(TriggerNotFound)
      .addError(TriggerUnsupported)
  )
  .add(
    write(
      "triggers",
      "delete",
      "Delete a trigger",
      "Deletes one of your triggers and its runs."
    )
      .setPayload(TriggerRef)
      .addSuccess(TriggerRef)
      .addError(TriggerNotFound)
  ) {}

export class RunsApi extends HttpApiGroup.make("runs")
  .add(
    read(
      "runs",
      "list",
      "List trigger runs",
      "Your triggers' runs, newest first, at most 100: the chain, whether the DM was sent and why not."
    )
      .setPayload(RunsQuery)
      .addSuccess(Runs)
  )
  .add(
    write(
      "runs",
      "retry",
      "Retry a trigger run",
      "Sends a run's DM again if it wasn't sent, or might not have been."
    )
      .setPayload(RunRef)
      .addSuccess(Run)
      .addError(RunNotFound)
      .addError(RunNotRetryable)
  ) {}
