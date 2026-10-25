import { Availability } from "@avazal/scheduling/availability";
import { CurrentMember } from "@avazal/schema/principal";
import type { SlotRequest } from "@avazal/schema/scheduling";
import { Effect } from "effect";

export const suggestSlots = ({ payload }: { readonly payload: SlotRequest }) =>
  Effect.gen(function* () {
    const { userId } = yield* CurrentMember;
    return yield* (yield* Availability).suggest(userId, payload);
  }).pipe(Effect.withSpan("SchedulingApi.suggest"));
