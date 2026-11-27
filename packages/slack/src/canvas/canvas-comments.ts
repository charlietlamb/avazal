import { ExternalId } from "@avazal/schema/chat/ids";
import type { CanvasComments } from "@avazal/schema/documents/canvas-comments";
import { Schema } from "effect";
import { optionalTsDate } from "../mapping/ts";
import { lenient } from "../schemas/lenient";

const CanvasCommentRoot = Schema.Struct({
  subtype: Schema.Literal("document_comment_root"),
  ts: Schema.String,
  text: Schema.optional(Schema.String),
  reply_count: Schema.optional(Schema.NonNegativeInt),
  reply_users: Schema.optional(Schema.Array(Schema.String)),
  latest_reply: Schema.optional(Schema.String),
  document_comment: Schema.optional(
    Schema.Struct({
      is_archived: Schema.optional(Schema.Boolean),
      is_visible: Schema.optional(Schema.Boolean),
    })
  ),
});
type CanvasCommentRoot = typeof CanvasCommentRoot.Type;

export const CanvasCommentRoots = Schema.Struct({
  messages: Schema.Array(lenient(CanvasCommentRoot)),
  has_more: Schema.optional(Schema.Boolean),
});

export const CanvasSections = Schema.Struct({
  sections: Schema.Array(Schema.Struct({ id: Schema.String })),
});

/* Slack's canvas editor names a block's comment thread after the block's section id, as `Qpc:t:…`; reading that thread with a snippet starts it. */
export const sectionThreadTs = (sectionId: string) =>
  `Qpc:${sectionId.replace("temp:", "t:")}`;

export const commentSnippet = (text: string) =>
  JSON.stringify({ mrkdwn: text });

const isOpen = (root: CanvasCommentRoot | null): root is CanvasCommentRoot =>
  root !== null &&
  root.document_comment?.is_archived !== true &&
  root.document_comment?.is_visible !== false &&
  (root.reply_count ?? 0) > 0;

/* Slack keeps a canvas's comments in a conversation named after the file: one Slackbot root per commented section, holding that section's text. */
export const canvasCommentThreads = ({
  messages,
  has_more,
}: typeof CanvasCommentRoots.Type): CanvasComments => ({
  threads: messages.filter(isOpen).map((root) => ({
    id: ExternalId.make(root.ts),
    text: root.text ?? "",
    replyCount: root.reply_count ?? 0,
    memberIds: (root.reply_users ?? []).map((user) => ExternalId.make(user)),
    latestReplyAt: optionalTsDate(root.latest_reply),
  })),
  complete: has_more !== true,
});
