import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  SharedViewable,
  ShareToken,
  ViewableKey,
  ViewableShare,
} from "../refs/viewable-share";
import { ItemDownload, ItemIndex } from "./agents/artifacts";
import { Authentication } from "./authentication";

const SHARED_PATH = "/v1/shared";

export const viewableSharePath = (id: string) =>
  `/v1/viewables/${encodeURIComponent(id)}/share`;

export const sharedViewablePath = (token: ShareToken) =>
  `${SHARED_PATH}/${token}`;

export const sharedItemPath = (
  token: ShareToken,
  index: number,
  download = false
) =>
  `${sharedViewablePath(token)}/items/${index}${download ? "?download=1" : ""}`;

const SharePath = Schema.Struct({ viewableId: ViewableKey });
const TokenPath = Schema.Struct({ token: ShareToken });

export class ViewableSharesApi extends HttpApiGroup.make("viewableShares")
  .add(
    HttpApiEndpoint.get("share", "/v1/viewables/:viewableId/share")
      .setPath(SharePath)
      .addSuccess(Schema.NullOr(ViewableShare))
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put("enableShare", "/v1/viewables/:viewableId/share")
      .setPath(SharePath)
      .addSuccess(ViewableShare)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.del("disableShare", "/v1/viewables/:viewableId/share")
      .setPath(SharePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}

export class SharedViewablesApi extends HttpApiGroup.make("sharedViewables")
  .add(
    HttpApiEndpoint.get("viewable", `${SHARED_PATH}/:token`)
      .setPath(TokenPath)
      .addSuccess(SharedViewable)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("item", `${SHARED_PATH}/:token/items/:index`)
      .setPath(Schema.Struct({ ...TokenPath.fields, index: ItemIndex }))
      .setUrlParams(ItemDownload)
      .addError(HttpApiError.NotFound)
  ) {}
