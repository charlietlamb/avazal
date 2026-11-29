import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { OrganizationRole } from "./access/org-permissions";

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
