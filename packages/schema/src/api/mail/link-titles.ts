import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import {
  LINK_ICON_PATH,
  LINK_IMAGE_PATH,
  LinkIconParams,
  LinkImageParams,
  LinkTitles,
  LinkTitlesRequest,
} from "../../mail/api/link-titles";
import { Authentication } from "../authentication";

export class LinkTitlesApi extends HttpApiGroup.make("links")
  .add(
    HttpApiEndpoint.post("titles", "/v1/links/titles")
      .setPayload(LinkTitlesRequest)
      .addSuccess(LinkTitles)
  )
  .add(
    HttpApiEndpoint.get("icon", LINK_ICON_PATH)
      .setUrlParams(LinkIconParams)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("image", LINK_IMAGE_PATH)
      .setUrlParams(LinkImageParams)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
