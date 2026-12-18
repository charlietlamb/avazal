import { HttpApiError, HttpApiMiddleware } from "@effect/platform";
import { Schema } from "effect";
import { NoOrganization } from "../errors";
import { CurrentMember } from "../principal";

export class Authentication extends HttpApiMiddleware.Tag<Authentication>()(
  "Authentication",
  {
    failure: Schema.Union(HttpApiError.Unauthorized, NoOrganization),
    provides: CurrentMember,
  }
) {}
