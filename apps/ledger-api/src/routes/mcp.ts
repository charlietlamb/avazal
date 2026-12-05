import { jsonRpcError } from "@avazal/agent-api/json-rpc-error";
import { makeAgentMcpHandler } from "@avazal/agent-api/make-agent-mcp-handler";
import { makeAgentMcpServer } from "@avazal/agent-api/make-agent-mcp-server";
import { operationsToolset } from "@avazal/agent-api/operations-toolset";
import type { CallerShape } from "@avazal/ledger/api/caller";
import { agentOperations } from "@avazal/ledger/api/catalog";
import { HttpApp } from "@effect/platform";
import { Effect, Either, Runtime } from "effect";
import { Callers } from "../auth/callers";
import { LedgerApiConfig, PROTECTED_RESOURCE_PATH } from "../config";

const SERVER_INFO = {
  name: "avazal-ledger",
  title: "Avazal Ledger",
  version: "1.0.0",
};

const INSTRUCTIONS =
  "The Avazal ledger holds every event from the organization's tools, linked into work items. Find people with people.find, a person's recent work with timeline.get, one work item with work.get, and why an event belongs to it with links.list, which gives each link's tier, rule, confidence and evidence. Only `confirmed`, `asserted` and `auto` links join work; `inferred` links are suggestions. Confirm or reject a suggestion with links.decide only when the person asks you to.";

const AUTHORIZATION = "authorization";

export const makeMcp = <E>(api: HttpApp.Default<E>) =>
  Effect.gen(function* () {
    const callers = yield* Callers;
    const { apiOrigin } = yield* LedgerApiConfig;
    const runtime = yield* Effect.runtime<never>();
    const signInRequired = jsonRpcError(
      401,
      -32_001,
      "Connect with OAuth, or send an avl_ API key",
      {
        "WWW-Authenticate": `Bearer resource_metadata="${apiOrigin}${PROTECTED_RESOURCE_PATH}"`,
      }
    );
    const authenticate = (request: Request) =>
      Runtime.runPromise(runtime)(
        callers
          .resolve(
            new Headers({
              [AUTHORIZATION]: request.headers.get(AUTHORIZATION) ?? "",
            })
          )
          .pipe(
            Effect.map(Either.right),
            Effect.catchAll(() =>
              Effect.succeed(Either.left(signInRequired.clone()))
            )
          )
      );
    return HttpApp.fromWebHandler(
      makeAgentMcpHandler<CallerShape>({
        api: HttpApp.toWebHandlerRuntime(runtime)(api),
        credentials: { added: {}, forwarded: [AUTHORIZATION] },
        authenticate: (_rpc, request) => authenticate(request),
        makeServer: (rpc, caller) =>
          makeAgentMcpServer({
            rpc,
            info: SERVER_INFO,
            instructions: INSTRUCTIONS,
            prompts: [],
            templates: [],
            toolset: operationsToolset(
              agentOperations().filter(
                ({ scope }) => scope === null || caller.scopes.includes(scope)
              ),
              rpc
            ),
          }),
      })
    );
  });
