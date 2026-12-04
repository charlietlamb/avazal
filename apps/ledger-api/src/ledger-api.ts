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
import { NotFound, StoreError } from "@avazal/ledger/store";
import { TriggerQuery, TriggerResult } from "@avazal/ledger/trigger";
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiGroup,
  OpenApi,
} from "@effect/platform";
import { Context } from "effect";

type Risk = "read" | "write" | "delete";
type Scope = "ledger:read" | "ledger:write" | "triggers:write";

export class OperationRisk extends Context.Tag(
  "@avazal/ledger-api/OperationRisk"
)<OperationRisk, Risk>() {}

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

const operations = HttpApiGroup.make("operations")
  .add(
    rpc("people", "/people.find", "Find people by name or mapped account")
      .setPayload(PeopleQuery)
      .addSuccess(PeopleResult)
  )
  .add(
    rpc("timeline", "/timeline.get", "Read a snapshot timeline for a person")
      .setPayload(TimelineQuery)
      .addSuccess(TimelineResult)
  )
  .add(
    rpc("chain", "/chains.get", "Follow refs to find related events")
      .setPayload(ChainQuery)
      .addSuccess(ChainResult)
  )
  .add(
    rpc("search", "/events.search", "Search stored events newest first")
      .setPayload(SearchQuery)
      .addSuccess(SearchResult)
  )
  .add(
    rpc(
      "log",
      "/events.write",
      "Append a batch of events with deduplication",
      "ledger:write",
      "write"
    )
      .setPayload(WriteQuery)
      .addSuccess(WriteResult)
  )
  .add(
    rpc(
      "triggers",
      "/triggers.manage",
      "List, create, update, or delete local trigger definitions",
      "triggers:write",
      "delete"
    )
      .setPayload(TriggerQuery)
      .addSuccess(TriggerResult)
  )
  .addError(StoreError)
  .addError(NotFound)
  .prefix("/v1");

export const LedgerApi = HttpApi.make("ledger")
  .add(operations)
  .annotate(OpenApi.Title, "Avazal Ledger Spike")
  .annotate(
    OpenApi.Description,
    "Loopback-only demo with a configured organization. Scopes and risks describe the contract; this spike does not implement production authentication."
  );
