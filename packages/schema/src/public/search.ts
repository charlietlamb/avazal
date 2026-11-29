import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { RefsApi } from "../api/refs";
import { ObjectSummary } from "../refs/object-summary";
import { MAX_SEARCH_RESULTS } from "../refs/refs-api";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcList } from "./rpc";

export class PublicSearchApi extends HttpApiGroup.make("search")
  .add(
    rpcList("search", "query", endpointOf(RefsApi, "search"), {
      scope: "search:read",
      risk: "read",
      summary: "Search everything",
      description: `One search across people, email threads, meetings, documents, chat conversations, lists and files, best match first, up to ${MAX_SEARCH_RESULTS} results. Each result has a _tag and id; read it in full with the matching get operation.`,
      item: ObjectSummary,
      filters: {
        q: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(200)),
      },
    })
  )
  .middleware(AgentAuthentication) {}
