import { HttpApiError, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { ArtifactInput, ArtifactItem } from "../agents/runs/artifacts";
import { AgentRunId } from "../agents/runs/ids";
import { ChatRejected } from "../chat/api/chat";
import { ChatWorkspaceId, ConversationId } from "../chat/ids";
import {
  DocumentConflict,
  DocumentDraft,
  DocumentId,
  DocumentInvalid,
  DocumentName,
  DocumentNotFound,
  DocumentRevision,
  DocumentRevisionId,
  DocumentStorageFailed,
  FileNode,
  FileNodeKind,
  Markdown,
} from "../documents/documents";
import {
  DocumentBodyWrite,
  DocumentOperation,
  PublishDocument,
} from "../documents/sync";
import { DocumentWorkItem } from "../tasks/work-documents";
import { AgentAuthentication, OutsideRun } from "./agent-authentication";
import { publicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

const PublishState = Schema.Struct({
  unpublished: Schema.Boolean.annotations({
    description: "Whether you have a draft that Slack does not have yet.",
  }),
  generation: Schema.Int.annotations({
    description: "The draft's generation, 0 when there is no draft.",
  }),
  canWrite: Schema.Boolean,
  operation: Schema.NullOr(DocumentOperation).annotations({
    description:
      "The publish asked about with operationId, or the one documents_publish just made. state is queued or applying while it runs, verified once Slack has it, conflict when the canvas changed in Slack first, failed or unknown otherwise.",
  }),
}).annotations({
  identifier: "PublishState",
  description: "Where a Slack canvas's draft stands against Slack.",
});

export const DocumentKind = Schema.Literal(
  "file",
  "folder",
  "page",
  "images",
  "report"
).annotations({
  identifier: "DocumentKind",
  description:
    "file is a markdown document or a file a run saved, folder holds documents, and page, images and report are what a run saved with documents_save.",
});

export const PublicDocument = Schema.Struct({
  ...ItemFields,
  title: Schema.String,
  kind: DocumentKind,
  parentId: Schema.NullOr(DocumentId),
  revisionId: Schema.NullOr(DocumentRevisionId),
  version: Schema.NullOr(Schema.Int),
  updatedAt: Schema.NullOr(Schema.String),
  conversation: Schema.NullOr(ConversationId).annotations({
    description: "The channel or DM a Slack canvas belongs to.",
  }),
  run: Schema.optional(AgentRunId).annotations({
    description: "The run that saved it with documents_save.",
  }),
  files: Schema.optional(Schema.Array(ArtifactItem)).annotations({
    description: "The files a run saved, in order.",
  }),
  markdown: Schema.optional(Markdown),
  draft: Schema.optional(Schema.NullOr(DocumentDraft)),
  publish: Schema.optional(Schema.NullOr(PublishState)),
  context: Schema.optional(
    Schema.Struct({
      folders: Schema.Array(FileNode).annotations({
        description: "The folders it sits in, outermost first.",
      }),
      workItems: Schema.Array(DocumentWorkItem).annotations({
        description:
          "Slack List items it is attached to. Read one with tasks_get.",
      }),
    })
  ),
}).annotations({
  identifier: "PublicDocument",
  description:
    "A document, folder, Slack canvas or something a run saved. A read adds its markdown, your canvas draft and publish state.",
});
export type PublicDocument = typeof PublicDocument.Type;

const Ref = {
  id: publicId({
    description:
      "A doc_ or aart_ id from documents_list, or a Slack canvas as chcv_…/<file>.",
  }),
};

const Filters = {
  source: Schema.optional(Schema.Literal("avazal", "slack")).annotations({
    description: "Only Avazal documents or only Slack canvases.",
  }),
  parentId: Schema.optional(Schema.NullOr(DocumentId)).annotations({
    description:
      "Only what is directly inside this folder. null lists the top level.",
  }),
  query: Schema.optional(Schema.NonEmptyTrimmedString).annotations({
    description: "Only names containing this text, ignoring case.",
  }),
  conversation: Schema.optional(ConversationId).annotations({
    description:
      "Only canvases in this channel or DM, from conversations_list.",
  }),
  account: Schema.optional(ChatWorkspaceId).annotations({
    description:
      "A Slack workspace from accounts_list. Add it to also list canvases not yet opened in Avazal.",
  }),
  run: Schema.optional(AgentRunId).annotations({
    description: "Only what this run saved.",
  }),
  kind: Schema.optional(DocumentKind).annotations({
    description: "Only this kind.",
  }),
};

const Guards = {
  expectedRevisionId: Schema.optional(DocumentRevisionId).annotations({
    description:
      "The revisionId from documents_get. Needed to change markdown; fails with DocumentConflict if someone saved since.",
  }),
  expectedGeneration: Schema.optional(
    Schema.Int.pipe(Schema.nonNegative())
  ).annotations({
    description:
      "draft.generation from documents_get, 0 when draft is null. Needed to change a canvas or restore a revision.",
  }),
  expectedVersion: Schema.optional(Schema.Int).annotations({
    description:
      "version from documents_get or documents_list. Needed to rename or move.",
  }),
};

export class PublicDocumentsApi extends HttpApiGroup.make("documents")
  .add(
    rpcList("documents", "list", {
      scope: "documents:read",
      risk: "read",
      summary: "List documents, folders and canvases",
      description:
        "Documents and folders you can see, Slack canvases and what runs saved, most recently updated first. Read one with documents_get.",
      item: PublicDocument,
      filters: Filters,
    }).addError(HttpApiError.NotFound)
  )
  .add(
    rpc("documents", "get", {
      scope: "documents:read",
      risk: "read",
      summary: "Read a document",
      resource: "documents",
      description:
        "A document's markdown, version, your canvas draft and, for a Slack canvas, its publish state. A run's report reads as markdown. The first read of a canvas brings it into Avazal. revisionId reads an earlier revision from documents_revisions. operationId adds the publish documents_publish started. context adds its folders and the tasks it is attached to. refresh pulls the canvas again from Slack.",
    })
      .setPayload(
        Schema.Struct({
          ...Ref,
          revisionId: Schema.optional(DocumentRevisionId),
          operationId: Schema.optional(DocumentOperation.fields.id),
          context: Schema.optional(Schema.Boolean),
          refresh: Schema.optional(Schema.Boolean),
        })
      )
      .addSuccess(PublicDocument)
      .addError(DocumentNotFound)
      .addError(DocumentStorageFailed)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    rpc("documents", "create", {
      scope: "documents:write",
      risk: "outward",
      summary: "Create a document, folder or canvas",
      description:
        "An Avazal document or folder (kind) in parentId, or with conversation a Slack canvas that is added as a tab there and posted to it. markdown is a document's first content.",
    })
      .setPayload(
        Schema.Struct({
          name: DocumentName,
          kind: Schema.optional(FileNodeKind),
          parentId: Schema.optional(Schema.NullOr(DocumentId)),
          markdown: Schema.optional(Markdown),
          conversation: Schema.optional(ConversationId).annotations({
            description:
              "Create a Slack canvas in this channel or DM, from conversations_list.",
          }),
        })
      )
      .addSuccess(PublicDocument)
      .addError(DocumentNotFound)
      .addError(DocumentConflict)
      .addError(DocumentInvalid)
      .addError(DocumentStorageFailed)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    rpc("documents", "update", {
      scope: "documents:write",
      risk: "inApp",
      summary: "Edit, rename, move or restore a document",
      description:
        "Changes the markdown, name or folder, or restores a revision. Pass the guards from documents_get so a change someone else made fails with DocumentConflict instead of being overwritten. On a Slack canvas markdown saves your draft and nothing reaches Slack until documents_publish; resolve saves merged markdown over the canvas's latest revision after a conflict.",
    })
      .setPayload(
        Schema.Struct({
          ...Ref,
          markdown: Schema.optional(Markdown),
          name: Schema.optional(DocumentName),
          parentId: Schema.optional(Schema.NullOr(DocumentId)),
          restore: Schema.optional(DocumentRevisionId).annotations({
            description: "Bring back this revision from documents_revisions.",
          }),
          resolve: Schema.optional(Schema.Boolean),
          ...Guards,
        })
      )
      .addSuccess(PublicDocument)
      .addError(DocumentNotFound)
      .addError(DocumentConflict)
      .addError(DocumentInvalid)
      .addError(DocumentStorageFailed)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    rpc("documents", "delete", {
      scope: "documents:write",
      risk: "inApp",
      summary: "Delete a document or folder",
      description:
        "Removes it from everyone's documents in Avazal. Slack is unchanged.",
    })
      .setPayload(Schema.Struct({ ...Ref, expectedVersion: Schema.Int }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(DocumentNotFound)
      .addError(DocumentConflict)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    rpcList("documents", "revisions", {
      scope: "documents:read",
      risk: "read",
      summary: "List a document's revisions",
      description:
        "Every saved version, newest first, with who made it. origin is native for an Avazal save, draft for an unpublished canvas edit and remote for a change made in Slack. Read one with documents_get.",
      item: DocumentRevision,
      filters: Ref,
    })
      .addError(DocumentNotFound)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    rpc("documents", "publish", {
      scope: "documents:write",
      risk: "outward",
      summary: "Publish a canvas draft to Slack",
      description:
        "Writes your draft to the Slack canvas, where everyone with access sees it. expectedGeneration is draft.generation from documents_get. Reuse idempotencyKey to retry safely. The result's publish.operation says how it went; follow it with documents_get and operationId until state is verified, conflict or failed.",
    })
      .setHeaders(
        Schema.Struct({
          "idempotency-key": Schema.optional(
            PublishDocument.fields.idempotencyKey
          ).annotations({
            description:
              "A retry key for this publish. Required if the JSON body does not supply idempotencyKey. If you send both, they must match.",
          }),
        })
      )
      .setPayload(
        Schema.Struct({
          ...Ref,
          expectedGeneration: Schema.Int.pipe(Schema.positive()),
          idempotencyKey: Schema.optional(
            PublishDocument.fields.idempotencyKey
          ),
          bodyWrite: Schema.optional(DocumentBodyWrite).annotations({
            description: "replace-document (default) or append-only.",
          }),
        })
      )
      .addSuccess(PublicDocument)
      .addError(DocumentNotFound)
      .addError(DocumentConflict)
      .addError(DocumentInvalid)
      .addError(DocumentStorageFailed)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    rpc("documents", "save", {
      scope: null,
      risk: "inApp",
      summary: "Save something a run made",
      description:
        "Save a page, screenshots, a markdown report or a file from this run as a document. It shows on the run card and opens in Avazal beside the chat, visible to the workspace. Pages render sandboxed with no network, so inline every script, style and image.",
    })
      .setPayload(ArtifactInput)
      .addSuccess(PublicDocument)
      .addError(OutsideRun)
  )
  .middleware(AgentAuthentication) {}
