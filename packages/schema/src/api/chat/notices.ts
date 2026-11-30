import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Authentication } from "../authentication";

export class NoticesApi extends HttpApiGroup.make("notices")
  .add(HttpApiEndpoint.get("stream", "/v1/notices/events"))
  .middleware(Authentication) {}
