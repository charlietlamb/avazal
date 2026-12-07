import { Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { BatchTooLarge } from "../../schema/errors";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { readWatermark } from "../../store/watermark";
import { canonicalOf } from "../model/seed-model";
import { readEventLinks } from "./event-links-repository";
import { readEvidence } from "./evidence-repository";
import { readIdentities } from "./identities-repository";
import { appendIdentities, mergeIdentities } from "./identity-repository";
import { appendLinks } from "./link-repository";
import { LinkStore, MAX_LINK_BATCH } from "./link-store";
import { audienceOf } from "../../store/visible";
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

      merge: (orgId, pair, decision) =>
        forOrg(
          "merge",
          orgId
        )(storeCall(() => mergeIdentities(db, orgId, pair, decision))),

      evidence: (link) =>
        asViewer("evidence", (viewer) =>
          Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
            readEvidence(
              db,
              { ...audienceOf(viewer), asOfSeq },
              canonicalOf(link)
            )
          )
        ),

      eventLinks: (event) =>
        asViewer("eventLinks", (viewer) =>
          Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
            readEventLinks(db, { ...audienceOf(viewer), asOfSeq }, event)
          )
        ),

      identities: (query) =>
        asViewer("identities", (viewer) =>
          Effect.flatMap(readWatermark(db, viewer.orgId), (asOfSeq) =>
            readIdentities(db, { ...audienceOf(viewer), asOfSeq }, query)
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
