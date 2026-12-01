import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { originOf } from "../public/automations/effect-origin";
import type { AmbientTool } from "./ambient-tools";

/* Applies an undoable effect as the current member, keyed by the request's idempotency key. */
export const applyAmbient = <I, E>(tool: AmbientTool<I, E>, input: I) =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    const apply = tool.apply(yield* AmbientEffects);
    return yield* apply(member, input, yield* originOf(member));
  }).pipe(Effect.withSpan(`Ambient.${tool.name}`));
