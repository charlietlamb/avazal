import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { ExternalId, toConversationId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import type {
  LinearComment,
  LinearCommentPage,
} from "@avazal/schema/linear/linear";
import type { TaskComments } from "@avazal/schema/tasks/comments";
import { Array as Arr, Order } from "effect";
import { linearMember } from "./linear-task-source";

export const LINEAR_APP_ID = ExternalId.make("linear-app");

const authorOf = ({ author }: LinearComment): ChatMessage["author"] =>
  author.userId === null
    ? {
        _tag: "App",
        appId: LINEAR_APP_ID,
        name: author.name,
        iconUrl: author.avatarUrl,
        iconEmoji: null,
        memberId: null,
      }
    : { _tag: "Member", memberId: ExternalId.make(author.userId) };

export const linearCommentMessage = (
  issueId: string,
  comment: LinearComment
): ChatMessage => ({
  conversationId: toConversationId(`chcv_linear_${issueId}`),
  id: ExternalId.make(comment.id),
  sentAt: comment.createdAt,
  author: authorOf(comment),
  kind: "message",
  system: null,
  content: plainRichText(comment.body),
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const byTime = Order.mapInput(
  Order.Date,
  (comment: LinearComment) => comment.createdAt
);

export const linearTaskComments = (
  workspaceId: ChatWorkspaceId,
  issueId: string,
  { comments, nextCursor }: LinearCommentPage
): TaskComments => ({
  messages: Arr.sort(comments, byTime).map((comment) =>
    linearCommentMessage(issueId, comment)
  ),
  members: Arr.dedupeWith(
    comments.flatMap(({ author: { userId, name, avatarUrl } }) =>
      userId === null ? [] : [{ id: userId, name, avatarUrl, email: null }]
    ),
    (a, b) => a.id === b.id
  ).map((user) => linearMember(workspaceId, user)),
  nextCursor,
  hasMore: nextCursor !== null,
});
