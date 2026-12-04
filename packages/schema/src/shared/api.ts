import { RunState } from "@avazal/harnesses/schema/run-state";
import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
} from "@effect/platform";
import { Context, type Option, Schema } from "effect";
import { AgentRunId } from "../agents/runs/ids";
import { ChatRejected } from "../chat/api/chat";
import { ConversationKind } from "../chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  SlackFileId,
  SlackListItemId,
  SlackMemberId,
} from "../chat/ids";
import { IdText } from "../ids/prefixed-id";
import { Member, UserId } from "../principal";
import { Task, TaskCreate, TaskSource, TaskValueUpdate } from "../tasks/tasks";

export const SharedCard = Schema.Struct({
  state: Schema.Literal("sign_in", "denied", "request", "gone", "pending"),
  workspaceName: Schema.optional(Schema.String),
  kind: Schema.optional(Schema.Literal("list", "item", "run", "doc")),
  sharerName: Schema.optional(Schema.String),
  sharerSlackUrl: Schema.optional(Schema.String),
  source: Schema.optional(
    Schema.Union(
      Schema.TaggedStruct("Channel", { name: Schema.String }),
      Schema.TaggedStruct("Private", {})
    )
  ),
});
export type SharedCard = typeof SharedCard.Type;

export const SharedRole = Schema.Union(
  Schema.TaggedStruct("Member", {}),
  Schema.TaggedStruct("Guest", { teamName: Schema.String }),
  Schema.TaggedStruct("Link", {})
);
export type SharedRole = typeof SharedRole.Type;

const SharedFrame = {
  viewer: SharedRole,
  conversationId: ConversationId,
  conversationName: Schema.String,
  conversationKind: ConversationKind,
  workspaceId: ChatWorkspaceId,
  workspaceName: Schema.String,
  viewerId: Schema.optional(SlackMemberId),
  partnerTeamName: Schema.optional(Schema.String),
  sharerName: Schema.optional(Schema.String),
  sharerSlackUrl: Schema.optional(Schema.String),
};

export const SharedObject = Schema.Union(
  Schema.TaggedStruct("List", {
    ...SharedFrame,
    fileId: SlackFileId,
    title: Schema.String,
  }),
  Schema.TaggedStruct("Item", {
    ...SharedFrame,
    fileId: SlackFileId,
    itemId: SlackListItemId,
    title: Schema.String,
  })
);
export type SharedObject = typeof SharedObject.Type;

export const DocBlock = Schema.Union(
  Schema.TaggedStruct("Paragraph", { text: Schema.String }),
  Schema.TaggedStruct("Heading", { text: Schema.String }),
  Schema.TaggedStruct("Check", { text: Schema.String, checked: Schema.Boolean })
);
export type DocBlock = typeof DocBlock.Type;

export const SharedDoc = Schema.TaggedStruct("Doc", {
  ...SharedFrame,
  fileId: SlackFileId,
  title: Schema.String,
  authorName: Schema.String,
  editedAt: Schema.NullOr(Schema.Date),
  snapshotAt: Schema.Date,
  blocks: Schema.Array(DocBlock),
});
export type SharedDoc = typeof SharedDoc.Type;

export const SharedRun = Schema.TaggedStruct("Run", {
  viewer: SharedRole,
  id: AgentRunId,
  workspaceName: Schema.String,
  title: Schema.String,
  agentName: Schema.String,
  runBy: Schema.String,
  state: RunState,
  startedAt: Schema.Date,
  endedAt: Schema.NullOr(Schema.Date),
  prompt: Schema.String,
  steps: Schema.Array(
    Schema.Struct({
      label: Schema.String,
      detail: Schema.optional(Schema.String),
    })
  ),
  answer: Schema.Array(Schema.String),
});
export type SharedRun = typeof SharedRun.Type;

export const SharedTarget = Schema.Union(
  Schema.TaggedStruct("List", { fileId: SlackFileId }),
  Schema.TaggedStruct("Item", { fileId: SlackFileId, itemId: SlackListItemId }),
  Schema.TaggedStruct("Canvas", { fileId: SlackFileId })
);
export type SharedTarget = typeof SharedTarget.Type;

const SLACK_ID = "[A-Za-z0-9]+";
const LIST_ID = new RegExp(`^lst_(${SLACK_ID})$`);
const ITEM_ID = new RegExp(`^tsk_(${SLACK_ID})\\.(${SLACK_ID})$`);
const CANVAS_ID = /^doc_(F[A-Z0-9]+)$/;
const decodeTarget = Schema.decodeUnknownOption(SharedTarget);

export const sharedTarget = (id: string): Option.Option<SharedTarget> => {
  const item = ITEM_ID.exec(id);
  if (item !== null) {
    return decodeTarget({ _tag: "Item", fileId: item[1], itemId: item[2] });
  }
  const canvas = CANVAS_ID.exec(id);
  if (canvas !== null) {
    return decodeTarget({ _tag: "Canvas", fileId: canvas[1] });
  }
  return decodeTarget({ _tag: "List", fileId: LIST_ID.exec(id)?.[1] });
};

export const SharedVisitor = Schema.Union(
  Schema.TaggedStruct("SignedOut", {}),
  Schema.TaggedStruct("SignedIn", {
    session: Schema.Struct({ userId: UserId }),
    member: Schema.OptionFromSelf(Member),
  })
);
export type SharedVisitor = typeof SharedVisitor.Type;

export class CurrentVisitor extends Context.Tag(
  "@avazal/schema/CurrentVisitor"
)<CurrentVisitor, SharedVisitor>() {}

export class PrincipalAuthentication extends HttpApiMiddleware.Tag<PrincipalAuthentication>()(
  "PrincipalAuthentication",
  { provides: CurrentVisitor }
) {}

const ObjectPath = Schema.Struct({ id: IdText });
const ListPath = Schema.Struct({ fileId: SlackFileId });
const ItemPath = Schema.Struct({ ...ListPath.fields, itemId: SlackListItemId });

export class SharedApi extends HttpApiGroup.make("shared")
  .add(
    HttpApiEndpoint.get("resolve", "/v1/shared/objects/:id")
      .setPath(ObjectPath)
      .setUrlParams(Schema.Struct({ link: Schema.optional(Schema.String) }))
      .addSuccess(Schema.Union(SharedObject, SharedRun, SharedDoc, SharedCard))
  )
  .add(
    HttpApiEndpoint.get("events", "/v1/shared/objects/:id/events")
      .setPath(ObjectPath)
      .addError(HttpApiError.NotFound)
  )
  .middleware(PrincipalAuthentication) {}

export class SharedListsApi extends HttpApiGroup.make("sharedLists")
  .add(
    HttpApiEndpoint.get("tasks", "/v1/shared/lists/:fileId/tasks")
      .setPath(ListPath)
      .addSuccess(TaskSource)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post("createTask", "/v1/shared/lists/:fileId/items")
      .setPath(ListPath)
      .setPayload(TaskCreate)
      .addSuccess(Task)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.patch(
      "updateTask",
      "/v1/shared/lists/:fileId/items/:itemId"
    )
      .setPath(ItemPath)
      .setPayload(TaskValueUpdate)
      .addSuccess(Task)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .middleware(PrincipalAuthentication) {}
