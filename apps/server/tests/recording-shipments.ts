import { Shipments } from "@avazal/ambient/ports/shipments";
import type { Shipment } from "@avazal/schema/assistant/shipment";
import { Effect, Ref } from "effect";

interface Recorded {
  readonly organizationId: string;
  readonly shipment: Shipment;
}

export const recordingShipments = Effect.gen(function* () {
  const recorded = yield* Ref.make<readonly Recorded[]>([]);
  return {
    shipments: Shipments.of({
      shipped: (organizationId, shipment) =>
        Ref.update(recorded, (all) => [...all, { organizationId, shipment }]),
    }),
    recorded: Ref.get(recorded),
  };
});
