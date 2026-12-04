import {
  ChainQuery,
  ChainResult,
  PeopleQuery,
  PeopleResult,
  SearchQuery,
  SearchResult,
  TimelineQuery,
  TimelineResult,
  WriteQuery,
  WriteResult,
} from "@avazal/ledger/read";
import { InvalidQuery, NotFound, StoreError } from "@avazal/ledger/store";
import {
  TriggerCreateQuery,
  TriggerDeleteQuery,
  TriggerListQuery,
  type TriggerQuery,
  TriggerResult,
  TriggerUpdateQuery,
} from "@avazal/ledger/trigger";
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiGroup,
  OpenApi,
} from "@effect/platform";
import { Context, type Schema } from "effect";

type Risk = "read" | "write" | "delete";
type Scope = "ledger:read" | "ledger:write" | "triggers:write";

export class OperationRisk extends Context.Tag(
  "@avazal/ledger-api/OperationRisk"
)<OperationRisk, Risk>() {}

type Action = (typeof TriggerQuery.Type)["op"];

export class TriggerAction extends Context.Tag(
  "@avazal/ledger-api/TriggerAction"
)<TriggerAction, Action>() {}

const jsonInput = <A, I, R>(schema: Schema.Schema<A, I, R>) =>
  schema.annotations({ parseOptions: { onExcessProperty: "error" } });

const rpc = <const Name extends string>(
  name: Name,
  path: `/${string}`,
  summary: string,
  scope: Scope = "ledger:read",
  risk: Risk = "read"
) =>
  HttpApiEndpoint.post(name, path)
    .annotate(OpenApi.Identifier, name)
    .annotate(OpenApi.Summary, summary)
    .annotate(OpenApi.Override, {
      "x-ledger-scope": scope,
      "x-ledger-risk": risk,
    })
    .annotate(OperationRisk, risk);

const triggerRpc = <
  const A extends Action,
  Q extends { readonly op: NoInfer<A> },
  I,
>(
  action: A,
  summary: string,
  risk: Risk,
  payload: Schema.Schema<Q, I, never>
) =>
  rpc(
    `triggers.${action}`,
    `/triggers.${action}`,
    summary,
    "triggers:write",
    risk
  )
    .annotate(TriggerAction, action)
    .setPayload(jsonInput(payload))
    .addSuccess(TriggerResult)
    .addError(NotFound);

const operations = HttpApiGroup.make("operations")
  .add(
    rpc("people", "/people.find", "Find people by name or mapped account")
      .setPayload(jsonInput(PeopleQuery))
      .addSuccess(PeopleResult)
  )
  .add(
    rpc("timeline", "/timeline.get", "Read a snapshot timeline for a person")
      .setPayload(jsonInput(TimelineQuery))
      .addSuccess(TimelineResult)
      .addError(InvalidQuery)
  )
  .add(
    rpc("chain", "/chains.get", "Follow refs to find related events")
      .setPayload(jsonInput(ChainQuery))
      .addSuccess(ChainResult)
      .addError(NotFound)
  )
  .add(
    rpc("search", "/events.search", "Search stored events newest first")
      .setPayload(jsonInput(SearchQuery))
      .addSuccess(SearchResult)
      .addError(InvalidQuery)
  )
  .add(
    rpc(
      "log",
      "/events.write",
      "Append a batch of events with deduplication",
      "ledger:write",
      "write"
    )
      .setPayload(jsonInput(WriteQuery))
      .addSuccess(WriteResult)
  )
  .add(
    triggerRpc(
      "list",
      "List local trigger definitions",
      "read",
      TriggerListQuery
    )
  )
  .add(
    triggerRpc(
      "create",
      "Save a local trigger definition",
      "write",
      TriggerCreateQuery
    )
  )
  .add(
    triggerRpc(
      "update",
      "Update a local trigger definition",
      "write",
      TriggerUpdateQuery
    )
  )
  .add(
    triggerRpc(
      "delete",
      "Delete a local trigger definition",
      "delete",
      TriggerDeleteQuery
    )
  )
  .addError(StoreError)
  .prefix("/v1");

export const LedgerApi = HttpApi.make("ledger")
  .add(operations)
  .annotate(OpenApi.Title, "Avazal Ledger Spike")
  .annotate(
    OpenApi.Description,
    "Loopback-only demo with a configured organization. Scopes and risks describe the contract; this spike does not implement production authentication."
  );
