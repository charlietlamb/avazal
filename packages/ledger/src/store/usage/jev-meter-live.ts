import {
  JevMeter,
  MeterUnavailable,
  SafeguardReached,
} from "@avazal/jev/jev-meter";
import { Clock, Config, Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { storeCall } from "../store-call";
import { reserveSpend, settleSpend } from "./meter-repository";

const unavailable = () => new MeterUnavailable();

export const JevMeterLive = Layer.effect(
  JevMeter,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const safeguardUsd = yield* Config.number(
      "LEDGER_SPEND_SAFEGUARD_USD"
    ).pipe(Config.withDefault(10));

    return JevMeter.of({
      reserve: (charge) =>
        Effect.gen(function* () {
          const at = yield* Clock.currentTimeMillis;
          const reserved = yield* storeCall(() =>
            reserveSpend(db, charge, at, safeguardUsd)
          ).pipe(Effect.mapError(unavailable));
          if (!reserved) {
            yield* Effect.logWarning("ledger spend safeguard reached");
            return yield* new SafeguardReached({ meter: charge.meter });
          }
          return { ...charge, at };
        }).pipe(
          Effect.annotateLogs({ orgId: charge.account, meter: charge.meter }),
          Effect.withSpan("JevMeter.reserve")
        ),
      settle: (reservation, spentUsd) =>
        storeCall(() =>
          settleSpend(db, reservation, reservation.at, spentUsd)
        ).pipe(
          Effect.asVoid,
          Effect.mapError(unavailable),
          Effect.withSpan("JevMeter.settle")
        ),
    });
  })
);
