import type { TriggerQuery } from "@avazal/ledger/trigger";
import { HttpApiEndpoint, OpenApi } from "@effect/platform";
import { Context } from "effect";

export type Risk = "read" | "write" | "delete";
type Scope = "ledger:read" | "ledger:write" | "triggers:write";

export class OperationRisk extends Context.Tag(
  "@avazal/ledger-api/OperationRisk"
)<OperationRisk, Risk>() {}

export type Action = (typeof TriggerQuery.Type)["op"];

export class TriggerAction extends Context.Tag(
  "@avazal/ledger-api/TriggerAction"
)<TriggerAction, Action>() {}

export const rpc = <const Name extends string>(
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
