import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatTracking } from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Shipment } from "@avazal/schema/assistant/shipment";
import type { MemberId } from "@avazal/schema/principal";
import { and, eq, ne } from "drizzle-orm";
import { Context, Effect, Layer, Match, type Option } from "effect";
import type { DraftDmFacts } from "../../domain/assistant/draft-dm";
import { draftDmFactsOf } from "./draft-dm-facts";
import { type DraftPlace, draftPlaceOf } from "./draft-place";

export interface ShipmentStoreShape {
  readonly asks: (
    organizationId: string,
    shipment: Shipment
  ) => Effect.Effect<readonly MessageRef[]>;
  readonly dmFacts: (
    organizationId: string,
    ref: MessageRef
  ) => Effect.Effect<Option.Option<DraftDmFacts>>;
  readonly draftPlace: (
    organizationId: string,
    ref: MessageRef,
    owner: MemberId
  ) => Effect.Effect<Option.Option<DraftPlace>>;
}

export class ShipmentStore extends Context.Tag("@avazal/ambient/ShipmentStore")<
  ShipmentStore,
  ShipmentStoreShape
>() {}

const shipped = Match.type<Shipment>().pipe(
  Match.tag("PullMerged", ({ repo, number }) =>
    and(eq(chatTracking.repo, repo), eq(chatTracking.pullRequestNumber, number))
  ),
  Match.tag("IssueClosed", ({ issueId }) =>
    eq(chatTracking.linearIssueId, issueId)
  ),
  Match.exhaustive
);

export const ShipmentStoreLive = Layer.effect(
  ShipmentStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const placeOf = draftPlaceOf(db);
    const factsOf = draftDmFactsOf(db, sealed);

    const asks = (organizationId: string, shipment: Shipment) =>
      Effect.promise(() =>
        db
          .select({
            conversationId: chatTracking.conversationId,
            messageId: chatTracking.messageId,
          })
          .from(chatTracking)
          .where(
            and(
              eq(chatTracking.organizationId, organizationId),
              ne(chatTracking.state, "done"),
              shipped(shipment)
            )
          )
      ).pipe(
        Effect.map((rows) =>
          rows.map(
            (row): MessageRef => ({
              source: "chat",
              conversationId: row.conversationId,
              id: row.messageId,
            })
          )
        ),
        Effect.withSpan("ShipmentStore.asks")
      );

    const draftPlace = (
      organizationId: string,
      ref: MessageRef,
      owner: MemberId
    ) =>
      placeOf(organizationId, ref, owner).pipe(
        Effect.withSpan("ShipmentStore.draftPlace")
      );

    const dmFacts = (organizationId: string, ref: MessageRef) =>
      factsOf(organizationId, ref).pipe(
        Effect.withSpan("ShipmentStore.dmFacts")
      );

    return ShipmentStore.of({ asks, draftPlace, dmFacts });
  })
);
