import type { ApiOperation } from "@avazal/agent-api/api-operation";
import { makeCatalog } from "@avazal/agent-api/make-catalog";
import { once } from "@avazal/agent-api/once";
import { Context, Option } from "effect";
import type { ScopeRule } from "../agents/agent-scopes";
import { API_PATH, isApprovalPath } from "./endpoints";
import { PublicApi } from "./public-api";
import { RequiredScope } from "./rpc";

export type PublicOperation = ApiOperation<ScopeRule>;

export const {
  agentOperations,
  operationName,
  operationNamed,
  operationsAt,
  publicOperations,
  requiredScopes,
} = makeCatalog(PublicApi, {
  base: API_PATH,
  include: (path) => !isApprovalPath(path),
  scope: (annotations) =>
    Option.getOrNull(Context.getOption(annotations, RequiredScope)),
});

export const personTools = once((): readonly string[] => [
  ...operationsAt("read"),
  ...operationsAt("inApp"),
]);

export const triggerTools = once((): readonly string[] => [
  ...operationsAt("read"),
  "messages_create",
  "runs_update",
  "runs_ask",
  "documents_save",
]);
