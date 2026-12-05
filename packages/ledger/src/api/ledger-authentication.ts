import { HttpApiMiddleware } from "@effect/platform";
import { Schema } from "effect";
import {
  KeyRequired,
  PersonRequired,
  ScopeRequired,
} from "../schema/api-errors";
import { StoreUnavailable } from "../schema/errors";
import { Caller } from "./caller";

export class LedgerAuthentication extends HttpApiMiddleware.Tag<LedgerAuthentication>()(
  "LedgerAuthentication",
  {
    failure: Schema.Union(
      KeyRequired,
      ScopeRequired,
      PersonRequired,
      StoreUnavailable
    ),
    provides: Caller,
  }
) {}
