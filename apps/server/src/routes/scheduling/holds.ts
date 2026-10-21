import { Holds } from "@avazal/scheduling/holds";
import type { HoldRequest } from "@avazal/schema/holds";
import { CurrentSession } from "@avazal/schema/mail";
import { Effect } from "effect";

export const placeHolds = ({ payload }: { readonly payload: HoldRequest }) =>
  Effect.gen(function* () {
    const { userId } = yield* CurrentSession;
    return yield* (yield* Holds).hold(userId, payload.draftId, payload.expiry);
  }).pipe(Effect.withSpan("SchedulingApi.hold"));

export const draftHolds = ({
  urlParams,
}: {
  readonly urlParams: { readonly draftId: string };
}) =>
  Effect.gen(function* () {
    const { userId } = yield* CurrentSession;
    return yield* (yield* Holds).forDraft(userId, urlParams.draftId);
  }).pipe(Effect.withSpan("SchedulingApi.holds"));
