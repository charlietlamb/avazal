import type { MessageRef } from "@avazal/schema/ambient/classification";
import { Context, type Effect } from "effect";

export interface LabelArrival {
  readonly message: MessageRef;
  readonly organizationId: string;
}

export class LabelArrivals extends Context.Tag("@avazal/ambient/LabelArrivals")<
  LabelArrivals,
  { readonly labelled: (arrival: LabelArrival) => Effect.Effect<void> }
>() {}
