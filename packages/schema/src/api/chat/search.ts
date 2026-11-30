import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { SearchPage, SearchParams } from "../../chat/api/search";
import { Authentication } from "../authentication";

export class ChatSearchApi extends HttpApiGroup.make("chatSearch")
  .add(
    HttpApiEndpoint.get("search", "/v1/chat/search")
      .setUrlParams(SearchParams)
      .addSuccess(SearchPage)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
