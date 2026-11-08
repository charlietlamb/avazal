import { OrganizationSettings } from "@avazal/auth/organizations/organization-settings";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";

const forbidden = () => new HttpApiError.Forbidden();

export const OrganizationApiLive = HttpApiBuilder.group(
  AvazalApi,
  "organization",
  (handlers) =>
    Effect.gen(function* () {
      const settings = yield* OrganizationSettings;

      return handlers
        .handle("settings", () =>
          Effect.flatMap(CurrentMember, settings.get).pipe(
            Effect.withSpan("OrganizationApi.settings")
          )
        )
        .handle("autoJoin", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            settings.setAutoJoin(member, payload.enabled)
          ).pipe(
            Effect.catchTag("NotPermitted", forbidden),
            Effect.withSpan("OrganizationApi.autoJoin"),
            Effect.annotateLogs({ enabled: payload.enabled })
          )
        )
        .handle("refreshBrand", () =>
          Effect.flatMap(CurrentMember, settings.refreshBrand).pipe(
            Effect.catchTag("NotPermitted", forbidden),
            Effect.withSpan("OrganizationApi.refreshBrand")
          )
        );
    })
);
