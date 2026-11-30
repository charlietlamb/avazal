import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { RefsApi } from "../api/refs";
import { ObjectSummary } from "../refs/object-summary";
import {
  MAX_RESOLVE_URLS,
  MAX_SEARCH_RESULTS,
  ResolveRefs,
} from "../refs/refs-api";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpc, rpcList } from "./rpc";

const OPEN_WITH =
  "Read each object with the operation for its _tag: Conversation with message → messages_get (message is the messageId), Conversation → conversations_get, List → lists_get or lists_item when item is set, File with kind canvas → canvases_get, Document → documents_get, MailThread → threads_get, CalendarEvent → events_get.";

export const ResolvedLinks = Schema.Struct({
  links: Schema.Array(
    Schema.Struct({
      url: Schema.String,
      object: Schema.NullOr(ObjectSummary).annotations({
        description:
          "What the link points to, or null when it is not a link Avazal knows or you cannot see it.",
      }),
    })
  ),
});
export type ResolvedLinks = typeof ResolvedLinks.Type;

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

export class PublicRefsApi extends HttpApiGroup.make("refs")
  .add(
    rpc("refs", "resolve", {
      scope: "search:read",
      risk: "read",
      summary: "Open links",
      description: `Say what up to ${MAX_RESOLVE_URLS} pasted links point to: Slack message permalinks, thread links, Slack List and canvas links, and avazal.com links. Each link comes back in order with its object, or null. ${OPEN_WITH}`,
    })
      .setPayload(ResolveRefs)
      .addSuccess(ResolvedLinks)
  )
  .middleware(AgentAuthentication) {}
