import { Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { readWatermark } from "../../store/watermark";
import { readEvidence } from "./evidence-repository";
import { appendIdentities } from "./identity-repository";
import { appendLinks } from "./link-repository";
import { LinkStore } from "./link-store";
import { findPeople } from "./people-repository";

export const LinkStoreLive = Layer.effect(
  LinkStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { asViewer, forOrg } = yield* makeStoreMethods("LinkStore");

    return LinkStore.of({
      assert: (orgId, assertions) =>
        forOrg(
          "assert",
          orgId
        )(storeCall(() => appendLinks(db, orgId, assertions))),

      identify: (orgId, assertions) =>
        forOrg(
          "identify",
          orgId
        )(storeCall(() => appendIdentities(db, orgId, assertions))),

      evidence: (link) =>
        asViewer("evidence", (viewer) =>
          Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
            readEvidence(db, { orgId: viewer.orgId, asOfSeq }, link)
          )
        ),

      people: (query) =>
        asViewer("people", (viewer) =>
          Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
            findPeople(db, viewer, asOfSeq, query)
          )
        ),
    });
  })
);
