import type { Shipment } from "@avazal/schema/assistant/shipment";
import { Context, type Effect } from "effect";

export class Shipments extends Context.Tag("@avazal/ambient/Shipments")<
  Shipments,
  {
    readonly shipped: (
      organizationId: string,
      shipment: Shipment
    ) => Effect.Effect<void>;
  }
>() {}
