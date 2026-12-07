import {
  AskFirst,
  Paginated,
  PersonOnly,
  RequiredRisk,
} from "@avazal/agent-api/operation-annotations";
import type { Risk } from "@avazal/agent-api/risk";
import { HttpApiEndpoint, OpenApi } from "@effect/platform";
import { Context, Option } from "effect";
import {
  BodyRejected,
  KeyRequired,
  PersonRequired,
  ScopeRequired,
} from "../schema/api-errors";
import { StoreUnavailable } from "../schema/errors";
import type { LedgerScope } from "../schema/oauth-scopes";
import { API_PATH } from "./endpoints";
import { LedgerAuthentication } from "./ledger-authentication";

export const OPENAPI_PATH = `${API_PATH}/openapi.json`;

export class RequiredScope extends Context.Tag("@avazal/ledger/RequiredScope")<
  RequiredScope,
  LedgerScope | null
>() {}

export const scopeOf = (annotations: Context.Context<never>) =>
  Option.getOrNull(Context.getOption(annotations, RequiredScope));

interface Docs {
  readonly askFirst?: boolean;
  readonly description: string;
  readonly paginated?: boolean;
  readonly personOnly?: boolean;
  readonly risk: Risk;
  readonly scope: LedgerScope | null;
  readonly summary: string;
}

const scopeDocs = ({ scope, personOnly }: Docs) => {
  if (personOnly) {
    return "Only a signed-in person can call this, never a key or an agent.";
  }
  return scope === null
    ? "Any valid credential may call this."
    : `Requires the \`${scope}\` scope.`;
};

export const operation = <const R extends string, const A extends string>(
  resource: R,
  action: A,
  docs: Docs
) => {
  const endpoint = HttpApiEndpoint.post(
    action,
    `${API_PATH}/${resource}.${action}` as const
  )
    .annotate(RequiredScope, docs.scope)
    .annotate(RequiredRisk, docs.risk)
    .annotate(AskFirst, docs.askFirst ?? false)
    .annotate(PersonOnly, docs.personOnly ?? false)
    .annotate(OpenApi.Summary, docs.summary)
    .annotate(OpenApi.Description, `${docs.description}\n\n${scopeDocs(docs)}`)
    .addError(BodyRejected)
    .addError(KeyRequired)
    .addError(ScopeRequired)
    .addError(PersonRequired)
    .addError(StoreUnavailable)
    .middleware(LedgerAuthentication);
  return docs.paginated ? endpoint.annotate(Paginated, true) : endpoint;
};
