import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ObjectSummary } from "../refs/object-summary";
import {
  MAX_RESOLVE_URLS,
  MAX_SEARCH_RESULTS,
  ResolveRefs,
} from "../refs/refs-api";
import { AgentAuthentication } from "./agent-authentication";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

export const SEARCH_TYPES = [
  "mail_thread",
  "calendar_event",
  "document",
  "conversation",
  "list",
  "file",
  "person",
  "run",
  "artifact",
  "linear_issue",
  "branch",
  "pull_request",
] as const;

export const PublicGithubResult = Schema.TaggedStruct("GitHub", {
  ...ItemFields,
  title: Schema.String,
  kind: Schema.Literal("branch", "pull_request"),
  repository: Schema.String,
  number: Schema.NullOr(Schema.Int),
}).annotations({
  identifier: "PublicGithubResult",
  description:
    "A GitHub branch or pull request. Pass its url as development to tasks_update.",
});
export type PublicGithubResult = typeof PublicGithubResult.Type;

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

const OPEN_WITH =
  "Read each object with the operation for its _tag: Conversation → conversations_get, or messages_get when message is set; List → lists_get or tasks_get when item is set; File → documents_get for a canvas; Document → documents_get; MailThread → conversations_get; CalendarEvent → events_get.";

export class PublicSearchApi extends HttpApiGroup.make("search")
  .add(
    rpcList("search", "query", {
      scope: "search:read",
      risk: "read",
      summary: "Search everything",
      description: `One search across people, email threads, meetings, documents, chat conversations, lists and files, best match first, up to ${MAX_SEARCH_RESULTS} results. Each result has a _tag; read it in full with the matching get operation. Set types to narrow, and to include GitHub branches and pull requests, which are searched only when asked for.`,
      item: Schema.Union(ObjectSummary, PublicGithubResult),
      filters: {
        q: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(200)),
        types: Schema.optional(Schema.Array(Schema.Literal(...SEARCH_TYPES))),
      },
    })
  )
  .add(
    rpc("search", "resolve", {
      scope: "search:read",
      risk: "read",
      summary: "Open links",
      description: `Say what up to ${MAX_RESOLVE_URLS} pasted links point to: Slack message permalinks, thread links, Slack List and canvas links, Linear and Gmail links and avazal.com links. Each link comes back in order with its object, or null. ${OPEN_WITH}`,
    })
      .setPayload(ResolveRefs)
      .addSuccess(ResolvedLinks)
  )
  .middleware(AgentAuthentication) {}
