import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { SlackFileId } from "../chat/ids";
import {
  SharedDocument,
  ShareToken,
  ViewableAccess,
  ViewableKey,
  ViewableLevelChange,
} from "../refs/viewable-share";
import { ItemDownload, ItemIndex } from "./agents/artifacts";
import { Authentication } from "./authentication";

const SHARED_PATH = "/v1/shared";

export const viewableAccessPath = (id: string) =>
  `/v1/viewables/${encodeURIComponent(id)}/access`;

export const viewableResetPath = (id: string) =>
  `${viewableAccessPath(id)}/reset`;

export const sharedViewablePath = (token: ShareToken) =>
  `${SHARED_PATH}/${token}`;

export const sharedItemPath = (
  token: ShareToken,
  index: number,
  download = false
) =>
  `${sharedViewablePath(token)}/items/${index}${download ? "?download=1" : ""}`;

export const sharedImagePath = (
  token: ShareToken,
  fileId: string,
  variant: "thumb" | "full"
) => `${sharedViewablePath(token)}/images/${fileId}?variant=${variant}`;

const AccessPath = Schema.Struct({ viewableId: ViewableKey });
const TokenPath = Schema.Struct({ token: ShareToken });

export class ViewableAccessApi extends HttpApiGroup.make("viewableAccess")
  .add(
    HttpApiEndpoint.get("access", "/v1/viewables/:viewableId/access")
      .setPath(AccessPath)
      .addSuccess(ViewableAccess)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put("setLevel", "/v1/viewables/:viewableId/access")
      .setPath(AccessPath)
      .setPayload(ViewableLevelChange)
      .addSuccess(ViewableAccess)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.post("resetLink", "/v1/viewables/:viewableId/access/reset")
      .setPath(AccessPath)
      .addSuccess(ViewableAccess)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}

export class SharedViewablesApi extends HttpApiGroup.make("sharedViewables")
  .add(
    HttpApiEndpoint.get("viewable", `${SHARED_PATH}/:token`)
      .setPath(TokenPath)
      .addSuccess(SharedDocument)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("item", `${SHARED_PATH}/:token/items/:index`)
      .setPath(Schema.Struct({ ...TokenPath.fields, index: ItemIndex }))
      .setUrlParams(ItemDownload)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("image", `${SHARED_PATH}/:token/images/:fileId`)
      .setPath(Schema.Struct({ ...TokenPath.fields, fileId: SlackFileId }))
      .setUrlParams(Schema.Struct({ variant: Schema.Literal("thumb", "full") }))
      .addError(HttpApiError.NotFound)
  ) {}
