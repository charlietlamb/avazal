import { OrganizationSettings } from "@avazal/auth/organization-settings";
import type { AutoJoinRequest } from "@avazal/schema/organization";
import { CurrentSession } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const organizationSettings = () =>
  Effect.gen(function* () {
    return yield* (yield* OrganizationSettings).get(yield* CurrentSession);
  }).pipe(Effect.withSpan("OrganizationApi.settings"));

export const setAutoJoin = ({
  payload,
}: {
  readonly payload: AutoJoinRequest;
}) =>
  Effect.gen(function* () {
    return yield* (yield* OrganizationSettings).setAutoJoin(
      yield* CurrentSession,
      payload.enabled
    );
  }).pipe(
    Effect.catchTag("NotPermitted", () => new HttpApiError.Forbidden()),
    Effect.withSpan("OrganizationApi.autoJoin"),
    Effect.annotateLogs({ enabled: payload.enabled })
  );

export const refreshBrand = () =>
  Effect.gen(function* () {
    return yield* (yield* OrganizationSettings).refreshBrand(
      yield* CurrentSession
    );
  }).pipe(
    Effect.catchTag("NotPermitted", () => new HttpApiError.Forbidden()),
    Effect.withSpan("OrganizationApi.refreshBrand")
  );
