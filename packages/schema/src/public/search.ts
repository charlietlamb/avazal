import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { MAX_SEARCH_RESULTS, RefsApi } from "../refs/refs-api";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom } from "./rpc";

export class PublicSearchApi extends HttpApiGroup.make("search")
  .add(
    rpcFrom("search", "query", endpointOf(RefsApi, "search"), {
      scope: "search:read",
      summary: "Search everything",
      description:
        "One search across people, email threads, meetings, documents, chat conversations, lists and files. Each result has a _tag and id; read it in full with the matching get operation.",
    }).setPayload(
      Schema.Struct({
        q: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(200)),
        limit: Schema.optional(
          Schema.Int.pipe(Schema.between(1, MAX_SEARCH_RESULTS))
        ),
      })
    )
  )
  .middleware(AgentAuthentication) {}
