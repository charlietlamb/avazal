import type { Probability } from "@avazal/schema/ai/probability";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { Context, type Effect, type Option } from "effect";
import type { FuzzyKind } from "../domain/links/decide";

export interface SameThingShape {
  readonly check: (
    organizationId: string,
    message: MessageRef,
    candidate: MessageRef,
    kind: FuzzyKind
  ) => Effect.Effect<Option.Option<Probability>>;
}

export class SameThing extends Context.Tag("@avazal/ambient/SameThing")<
  SameThing,
  SameThingShape
>() {}
