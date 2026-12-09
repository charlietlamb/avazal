import { BrandLookup, BrandLookupLive } from "@avazal/brand/brand-lookup";
import { FetchHttpClient } from "@effect/platform";
import { Context, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { RawDelivery } from "../../../intake/schemes/scheme";
import {
  brandSender,
  claimSender,
  type SenderTarget,
} from "../../../intake/store/sender-repository";
import { senderDomain } from "./sender-domain";

export class SenderNames extends Context.Tag("@avazal/ledger/SenderNames")<
  SenderNames,
  {
    readonly name: (
      target: SenderTarget,
      delivery: RawDelivery
    ) => Effect.Effect<void>;
  }
>() {}

export const SenderNamesBase = Layer.effect(
  SenderNames,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const brands = yield* BrandLookup;
    const named = (target: SenderTarget, domain: string) =>
      Effect.gen(function* () {
        if (!(yield* claimSender(db, target, domain))) {
          return;
        }
        const brand = yield* brands.lookup(domain);
        if (Option.isSome(brand)) {
          yield* brandSender(db, target, brand.value);
        }
      }).pipe(Effect.annotateLogs({ domain }));
    return SenderNames.of({
      name: (target, delivery) =>
        Effect.forEach(
          Option.toArray(senderDomain(delivery)),
          (domain) => named(target, domain),
          { discard: true }
        ).pipe(
          Effect.catchAll(() => Effect.logWarning("webhook sender not named")),
          Effect.annotateLogs({ sourceId: target.sourceId }),
          Effect.withSpan("SenderNames.name")
        ),
    });
  })
);

export const SenderNamesLive = SenderNamesBase.pipe(
  Layer.provide(BrandLookupLive.pipe(Layer.provide(FetchHttpClient.layer)))
);
