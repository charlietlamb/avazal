import { LedgerApi } from "@avazal/ledger/api";
import { EventStore } from "@avazal/ledger/store";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";

const OperationsLive = HttpApiBuilder.group(
  LedgerApi,
  "operations",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      return handlers
        .handle("people", ({ payload }) => store.people(payload))
        .handle("timeline", ({ payload }) => store.timeline(payload))
        .handle("chain", ({ payload }) => store.chain(payload))
        .handle("search", ({ payload }) => store.search(payload))
        .handle("log", ({ payload }) => store.write(payload))
        .handle("triggers.list", ({ payload }) => store.trigger(payload))
        .handle("triggers.create", ({ payload }) => store.trigger(payload))
        .handle("triggers.update", ({ payload }) => store.trigger(payload))
        .handle("triggers.delete", ({ payload }) => store.trigger(payload));
    })
);

const ApiLive = HttpApiBuilder.api(LedgerApi).pipe(
  Layer.provide(OperationsLive)
);

export const LedgerHttpLive = HttpApiBuilder.middlewareOpenApi({
  path: "/v1/openapi.json",
}).pipe(Layer.provideMerge(ApiLive));
