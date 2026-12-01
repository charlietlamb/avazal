import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  DevelopmentLink,
  PullChoice,
  WorkDevelopmentApi,
} from "../api/tasks/development";
import { WorkDocumentsApi } from "../api/tasks/documents";
import { GithubWorkApi, WorkApi } from "../api/tasks/work";
import { ConversationId } from "../chat/ids";
import { DocumentId } from "../documents/documents";
import { GithubCandidate, WorkItemId } from "../tasks/work";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const WorkRef = Schema.Struct({
  conversationId: ConversationId.annotations({
    description: "The channel or DM the Slack List is in, from lists_list.",
  }),
  id: WorkItemId.annotations({
    description: "The item's work.id, from lists_get or lists_item.",
  }),
});

const DocumentRef = Schema.Struct({
  ...WorkRef.fields,
  documentId: DocumentId.annotations({
    description: "A doc_ id from documents_list.",
  }),
});

export class PublicWorkApi extends HttpApiGroup.make("work")
  .add(
    rpcFrom("work", "get", endpointOf(WorkApi, "detail"), {
      scope: "chat:read",
      risk: "read",
      summary: "Read a work item",
      resource: "work-items",
      description:
        "A Slack List item with what Avazal tracks for it: the linked GitHub branch or pull request (development), attached documents, whether it is done (completion) and whether it completes itself when its pull request merges (automation).",
    }).setPayload(WorkRef)
  )
  .add(
    rpcFrom("work", "complete", endpointOf(WorkApi, "complete"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Mark a work item done or not done",
      description:
        "Sets the item's done field in the Slack List; desired is true for done and false to reopen. expectedVersion is completion.version from work_get. The change is applied in the background: read work_get until completion.operation.state is verified. Reuse requestId to retry safely.",
    }).setPayload(
      Schema.Struct({
        ...WorkRef.fields,
        desired: Schema.Boolean,
        expectedVersion: Schema.NonNegativeInt,
        requestId: Schema.optional(Schema.UUID).annotations({
          description: "Any new UUID. Generated for you when omitted.",
        }),
      })
    )
  )
  .add(
    rpcFrom("work", "archive", endpointOf(WorkApi, "setArchived"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Archive or unarchive a work item",
      description:
        "Hides the item from Avazal's list views for everyone in your organization, or brings it back. The Slack List is unchanged.",
    }).setPayload(
      Schema.Struct({ ...WorkRef.fields, archived: Schema.Boolean })
    )
  )
  .add(
    rpcFrom("work", "merge_rule", endpointOf(WorkApi, "setMergeRule"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Complete a work item when its pull request merges",
      description:
        "Turns on or off marking the item done once its linked pull request merges.",
    }).setPayload(Schema.Struct({ ...WorkRef.fields, enabled: Schema.Boolean }))
  )
  .add(
    rpcList("work", "candidates", endpointOf(GithubWorkApi, "candidates"), {
      scope: "chat:read",
      risk: "read",
      summary: "List GitHub branches and pull requests to link",
      description:
        "Branches and pull requests in the GitHub repositories your organization connected, in the order the app shows them. Pass a url to work_link.",
      item: GithubCandidate,
    })
  )
  .add(
    rpcFrom("work", "link", endpointOf(WorkDevelopmentApi, "link"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Link a GitHub branch or pull request",
      description:
        "Links a work item to a GitHub branch or pull request by its url, from work_candidates or GitHub, replacing any earlier link. expectedVersion is development.version from work_get, or null when nothing is linked yet.",
    }).setPayload(
      Schema.Struct({
        ...DevelopmentLink.fields,
        ...WorkRef.fields,
      })
    )
  )
  .add(
    rpcFrom("work", "choose_pull", endpointOf(WorkDevelopmentApi, "choose"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Choose which pull request a work item tracks",
      description:
        "When a linked branch has several pull requests, picks the one that counts. pullId is an id from development.pulls and expectedVersion is development.version, both from work_get.",
    }).setPayload(
      Schema.Struct({
        ...PullChoice.fields,
        ...WorkRef.fields,
      })
    )
  )
  .add(
    rpcFrom("work", "unlink", endpointOf(WorkDevelopmentApi, "unlink"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Unlink a work item's branch or pull request",
      description:
        "Removes the GitHub link. expectedVersion is development.version from work_get.",
    }).setPayload(
      Schema.Struct({
        ...WorkRef.fields,
        expectedVersion: Schema.NonNegativeInt,
      })
    )
  )
  .add(
    rpcFrom("work", "attach", endpointOf(WorkDocumentsApi, "link"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Attach a document to a work item",
      description:
        "Attaches an Avazal document to the item, where everyone who can see the item finds it.",
    }).setPayload(DocumentRef)
  )
  .add(
    rpcFrom("work", "detach", endpointOf(WorkDocumentsApi, "unlink"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Detach a document from a work item",
      description: "Removes a document attached with work_attach.",
    }).setPayload(DocumentRef)
  )
  .middleware(AgentAuthentication) {}
