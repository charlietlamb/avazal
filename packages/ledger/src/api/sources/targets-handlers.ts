import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import type { CallerShape } from "../caller";
import { LedgerApi } from "../ledger-api";
import { sourceCaller } from "./source-caller";
import { SourceConnectors } from "./source-connectors";
import {
  connectedOf,
  requireAdminSession,
  requireConnected,
  sourceStateOf,
} from "./source-guards";

const WEBHOOK_HINT =
  "Webhook sources record whatever is sent to them, so they have no channels, repos or teams to choose.";

export const TargetsLive = HttpApiBuilder.group(
  LedgerApi,
  "targets",
  (handlers) =>
    Effect.gen(function* () {
      const connectors = yield* SourceConnectors;
      const targetsOf = (caller: CallerShape, sourceId: string) =>
        Effect.flatMap(sourceStateOf(caller, sourceId), ({ source, status }) =>
          Effect.map(connectedOf(source, WEBHOOK_HINT), (kind) => ({
            targets: connectors[kind].targets,
            status,
          }))
        );
      return handlers
        .handle("list", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const { targets } = yield* targetsOf(caller, payload.sourceId);
            if (payload.organization) {
              yield* requireAdminSession(caller);
            }
            return yield* targets.list(
              caller,
              payload.sourceId,
              payload.cursor,
              payload.organization === true
            );
          })
        )
        .handle("set", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const { targets, status } = yield* targetsOf(
              caller,
              payload.sourceId
            );
            if (targets.adminOnly || payload.organization) {
              yield* requireAdminSession(caller);
            }
            yield* requireConnected(status);
            yield* targets.set(
              caller,
              payload.sourceId,
              payload.ids,
              payload.organization === true
            );
            return payload;
          })
        );
    })
);
