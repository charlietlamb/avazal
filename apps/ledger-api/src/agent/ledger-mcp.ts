import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { AgentAskers } from "@avazal/ledger/agent/agent-askers";
import { AgentTurnOff } from "@avazal/ledger/agent/agent-turn";
import { MCP_PATH } from "@avazal/ledger/api/endpoints";
import { GmailFeedNone } from "@avazal/ledger/sources/gmail/gmail-feed";
import { HttpApp, HttpRouter } from "@effect/platform";
import { Context, Effect, Layer, Runtime } from "effect";
import { LedgerApiConfigLive, withLedgerConfig } from "../config";
import { ledgerCoreLayer, triggerPostInLayer } from "../ledger-api-live";
import { makeApi } from "../routes/api";
import { makeMcp } from "../routes/mcp";

type Handler = (request: Request) => Promise<Response>;
type Api = Effect.Effect.Success<typeof makeApi>;

export class LedgerMcp extends Context.Tag("@avazal/ledger-api/LedgerMcp")<
  LedgerMcp,
  {
    readonly askerToken: (teamId: string, userId: string) => Promise<string>;
    readonly handle: Handler;
  }
>() {}

const make = (wrap: (api: Api) => Api) =>
  Effect.gen(function* () {
    const mcp = yield* makeMcp(wrap(yield* makeApi));
    const askers = yield* AgentAskers;
    const runtime = yield* Effect.runtime<never>();
    return LedgerMcp.of({
      askerToken: (teamId, userId) =>
        Runtime.runPromise(runtime)(askers.issue({ teamId, userId })),
      handle: HttpApp.toWebHandlerRuntime(runtime)(
        HttpRouter.post(HttpRouter.empty, MCP_PATH, mcp)
      ),
    });
  });

export const ledgerMcpLayer = <CE, CR>(
  crypto: Layer.Layer<Layer.Layer.Success<typeof CryptoLive>, CE, CR>,
  wrap: (api: Api) => Api = (api) => api
) =>
  withLedgerConfig(
    Layer.effect(LedgerMcp, make(wrap)).pipe(
      Layer.provide(triggerPostInLayer(AgentTurnOff)),
      Layer.provide(
        ledgerCoreLayer(
          Layer.merge(DatabaseConfigLive, DatabaseActivityLive),
          crypto
        )
      )
    )
  ).pipe(
    Layer.provide(
      Layer.mergeAll(LedgerApiConfigLive, GmailFeedNone, Layer.scope)
    )
  );

export const LedgerMcpLive = ledgerMcpLayer(CryptoLive);
