import { Context, Effect, Layer } from "effect";
import { LedgerDatabase } from "../db/ledger-database";
import { IntakeLimits } from "../intake/intake-limits";
import type { StoreUnavailable } from "../schema/errors";
import type { OrganizationId } from "../schema/ids";
import { storeCall } from "../store/store-call";
import type { SweepTable } from "./sweep-job";
import { wake } from "./sweep-queue";
import { requeueDead } from "./sweep-repository";

export class DeadLetters extends Context.Tag("@avazal/ledger/DeadLetters")<
  DeadLetters,
  {
    readonly replay: (
      table: SweepTable,
      orgId: OrganizationId
    ) => Effect.Effect<number, StoreUnavailable>;
  }
>() {}

export const DeadLettersLive = Layer.effect(
  DeadLetters,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { maxAttempts } = yield* IntakeLimits;

    return DeadLetters.of({
      replay: (table, orgId) =>
        storeCall(() => requeueDead(db, table, orgId, maxAttempts)).pipe(
          Effect.tap((count) =>
            count === 0 ? Effect.void : wake(db, [{ orgId, table }])
          ),
          Effect.tap((count) =>
            Effect.logInfo("dead rows replayed").pipe(
              Effect.annotateLogs({ count })
            )
          ),
          Effect.annotateLogs({ table }),
          Effect.withSpan("DeadLetters.replay", { attributes: { orgId } })
        ),
    });
  })
);
