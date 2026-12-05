import { Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { BatchTooLarge } from "../../schema/errors";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { readWatermark } from "../../store/watermark";
import { canonicalOf, relationClass } from "../model/seed-model";
import { readEvidence } from "./evidence-repository";
import { appendIdentities } from "./identity-repository";
import { appendLinks } from "./link-repository";
import { LinkStore, MAX_LINK_BATCH } from "./link-store";
import { findPeople } from "./people-repository";
import { reclassifyEdges } from "./reclassify-repository";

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
        )(
          Effect.if(assertions.length > MAX_LINK_BATCH, {
            onTrue: () =>
              Effect.fail(
                new BatchTooLarge({
                  max: MAX_LINK_BATCH,
                  hint: `Send at most ${MAX_LINK_BATCH} links per call`,
                })
              ),
            onFalse: () =>
              storeCall(() =>
                appendLinks(db, orgId, assertions.map(canonicalOf))
              ),
          })
        ),

      identify: (orgId, assertions) =>
        forOrg(
          "identify",
          orgId
        )(storeCall(() => appendIdentities(db, orgId, assertions))),

      reclassify: (orgId) =>
        forOrg(
          "reclassify",
          orgId
        )(storeCall(() => reclassifyEdges(db, orgId, relationClass))),

      evidence: (link) =>
        asViewer("evidence", (viewer) =>
          Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
            readEvidence(
              db,
              { orgId: viewer.orgId, asOfSeq },
              canonicalOf(link)
            )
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
