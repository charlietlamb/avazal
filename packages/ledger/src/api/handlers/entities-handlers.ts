import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { makeEntityReader } from "../../store/entities/read-entity";
import { Caller } from "../caller";
import { LedgerApi } from "../ledger-api";
import { sourceCaller } from "../sources/source-caller";

export const EntitiesLive = HttpApiBuilder.group(
  LedgerApi,
  "entities",
  (handlers) =>
    Effect.gen(function* () {
      const read = yield* makeEntityReader(yield* LedgerDatabase);
      return handlers.handle("get", ({ payload }) =>
        Effect.flatMap(
          payload.ref.kind === "source" ? sourceCaller : Caller,
          (caller) => read(caller, payload)
        )
      );
    })
);
