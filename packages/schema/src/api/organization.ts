import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import {
  AutoJoinRequest,
  BrandNotFound,
  DomainIneligible,
  DomainTaken,
  OrganizationSettings,
  RefreshedBrand,
} from "../organization";
import { Authentication } from "./authentication";

export class OrganizationApi extends HttpApiGroup.make("organization")
  .add(
    HttpApiEndpoint.get("settings", "/v1/org/settings").addSuccess(
      OrganizationSettings
    )
  )
  .add(
    HttpApiEndpoint.put("autoJoin", "/v1/org/settings/auto-join")
      .setPayload(AutoJoinRequest)
      .addSuccess(OrganizationSettings)
      .addError(HttpApiError.Forbidden)
      .addError(DomainIneligible)
      .addError(DomainTaken)
  )
  .add(
    HttpApiEndpoint.post("refreshBrand", "/v1/org/brand/refresh")
      .addSuccess(RefreshedBrand)
      .addError(HttpApiError.Forbidden)
      .addError(DomainIneligible)
      .addError(BrandNotFound)
  )
  .middleware(Authentication) {}
