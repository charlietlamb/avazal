import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { OrganizationRole, RequiredPermission } from "./access/org-permissions";
import { Authentication } from "./principal";

export const OrganizationSettings = Schema.Struct({
  role: OrganizationRole,
  autoJoinDomain: Schema.NullOr(Schema.String),
  eligibleDomain: Schema.NullOr(Schema.String),
});
export type OrganizationSettings = typeof OrganizationSettings.Type;

export const AutoJoinRequest = Schema.Struct({ enabled: Schema.Boolean });
export type AutoJoinRequest = typeof AutoJoinRequest.Type;

export class DomainIneligible extends Schema.TaggedError<DomainIneligible>()(
  "DomainIneligible",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

export class DomainTaken extends Schema.TaggedError<DomainTaken>()(
  "DomainTaken",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

export class BrandNotFound extends Schema.TaggedError<BrandNotFound>()(
  "BrandNotFound",
  {},
  HttpApiSchema.annotations({ status: 404 })
) {}

export const RefreshedBrand = Schema.Struct({ logo: Schema.String });
export type RefreshedBrand = typeof RefreshedBrand.Type;

export class OrganizationApi extends HttpApiGroup.make("organization")
  .add(
    HttpApiEndpoint.get("settings", "/v1/org/settings").addSuccess(
      OrganizationSettings
    )
  )
  .add(
    HttpApiEndpoint.put("autoJoin", "/v1/org/settings/auto-join")
      .annotate(RequiredPermission, { organization: ["update"] })
      .setPayload(AutoJoinRequest)
      .addSuccess(OrganizationSettings)
      .addError(HttpApiError.Forbidden)
      .addError(DomainIneligible)
      .addError(DomainTaken)
  )
  .add(
    HttpApiEndpoint.post("refreshBrand", "/v1/org/brand/refresh")
      .annotate(RequiredPermission, { organization: ["update"] })
      .addSuccess(RefreshedBrand)
      .addError(HttpApiError.Forbidden)
      .addError(DomainIneligible)
      .addError(BrandNotFound)
  )
  .middleware(Authentication) {}
