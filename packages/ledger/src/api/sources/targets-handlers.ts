import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import type { CallerShape } from "../caller";
import { LedgerApi } from "../ledger-api";
import { sourceCaller } from "./source-caller";
import { SourceConnectors } from "./source-connectors";
import { connectedOf, requireAdminSession, sourceOf } from "./source-guards";

const WEBHOOK_HINT =
  "Webhook sources record whatever is sent to them, so they have no channels, repos or teams to choose.";

export const TargetsLive = HttpApiBuilder.group(
  LedgerApi,
  "targets",
  (handlers) =>
    Effect.gen(function* () {
      const connectors = yield* SourceConnectors;
      const targetsOf = (caller: CallerShape, sourceId: string) =>
        Effect.flatMap(sourceOf(caller, sourceId), (source) =>
          Effect.map(
            connectedOf(source, WEBHOOK_HINT),
            (kind) => connectors[kind].targets
          )
        );
      return handlers
        .handle("list", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const targets = yield* targetsOf(caller, payload.sourceId);
            return yield* targets.list(
              caller.orgId,
              payload.sourceId,
              payload.cursor
            );
          })
        )
        .handle("set", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const targets = yield* targetsOf(caller, payload.sourceId);
            if (targets.adminOnly) {
              yield* requireAdminSession(caller);
            }
            yield* targets.set(caller, payload.sourceId, payload.ids);
            return payload;
          })
        );
    })
);
