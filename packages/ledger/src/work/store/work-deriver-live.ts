import type { Cipher } from "@avazal/crypto/sealing/cipher";
import { Clock, Effect, Layer, Runtime } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { CurrentLinkModel } from "../../links/model/link-model-live";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { seqWrite } from "../../store/watermark";
import { derivePass } from "./pass";
import { WorkDeriver } from "../work-deriver";

export const WorkDeriverLive = Layer.effect(
  WorkDeriver,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { model } = yield* CurrentLinkModel;
    const { forOrg } = yield* makeStoreMethods("WorkDeriver");

    return WorkDeriver.of({
      derive: (orgId, after) =>
        forOrg(
          "derive",
          orgId
        )(
          Effect.gen(function* () {
            const run = Runtime.runPromise(yield* Effect.runtime<Cipher>());
            const now = new Date(yield* Clock.currentTimeMillis);
            return yield* storeCall(() =>
              seqWrite(db, orgId, derivePass({ model, now, orgId, run }, after))
            );
          })
        ),
    });
  })
);
