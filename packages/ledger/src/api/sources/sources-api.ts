import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import {
  MappingUnsupported,
  SourceNotFound,
  SourceQuotaReached,
} from "../../intake/intake-errors";
import { CursorRejected, StoreUnavailable } from "../../schema/errors";
import { Page } from "../../schema/page";
import { CallerAuth, Forbidden } from "../caller";
import {
  CreateSource,
  DeliveriesQuery,
  DeliveryView,
  SourceCatalog,
  SourceList,
  SourceRef,
  SourceView,
  SourceWithSecret,
  UpdateSource,
} from "./sources-schema";

class SourcesGroup extends HttpApiGroup.make("sources")
  .add(
    HttpApiEndpoint.post("create", "/v1/sources.create")
      .setPayload(CreateSource)
      .addSuccess(SourceWithSecret, { status: 201 })
      .addError(SourceQuotaReached)
      .addError(SourceNotFound)
      .addError(MappingUnsupported)
  )
  .add(HttpApiEndpoint.post("list", "/v1/sources.list").addSuccess(SourceList))
  .add(
    HttpApiEndpoint.post("catalog", "/v1/sources.catalog").addSuccess(
      SourceCatalog
    )
  )
  .add(
    HttpApiEndpoint.post("get", "/v1/sources.get")
      .setPayload(SourceRef)
      .addSuccess(SourceView)
      .addError(SourceNotFound)
  )
  .add(
    HttpApiEndpoint.post("update", "/v1/sources.update")
      .setPayload(UpdateSource)
      .addSuccess(SourceView)
      .addError(SourceNotFound)
      .addError(MappingUnsupported)
  )
  .add(
    HttpApiEndpoint.post("rotateSecret", "/v1/sources.rotateSecret")
      .setPayload(SourceRef)
      .addSuccess(SourceWithSecret)
      .addError(SourceNotFound)
  )
  .addError(Forbidden)
  .addError(StoreUnavailable) {}

class DeliveriesGroup extends HttpApiGroup.make("deliveries")
  .add(
    HttpApiEndpoint.post("list", "/v1/deliveries.list")
      .setPayload(DeliveriesQuery)
      .addSuccess(Page(DeliveryView))
      .addError(SourceNotFound)
      .addError(CursorRejected)
  )
  .addError(Forbidden)
  .addError(StoreUnavailable) {}

export class SourcesApi extends HttpApi.make("ledger-sources")
  .add(SourcesGroup)
  .add(DeliveriesGroup)
  .middleware(CallerAuth) {}
