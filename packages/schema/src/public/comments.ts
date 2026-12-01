import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { AgentAuthentication } from "./agent-authentication";
import { Body, withBody } from "./body";
import { PublicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";
import { TaskPerson } from "./tasks";

export const PublicComment = Schema.Struct({
  ...ItemFields,
  thread: Schema.NullOr(Schema.String).annotations({
    description:
      "A canvas comment thread's id, to pass as thread. null on task comments.",
  }),
  anchor: Schema.NullOr(Schema.String).annotations({
    description: "The canvas text a thread is attached to.",
  }),
  replies: Schema.NullOr(Schema.NonNegativeInt),
  author: Schema.NullOr(TaskPerson),
  markdown: Schema.NullOr(Schema.String),
  sentAt: Schema.NullOr(Schema.Date),
}).annotations({
  identifier: "PublicComment",
  description:
    "A comment on a task or canvas. Listing a canvas without thread returns its threads, with anchor and replies and no text.",
});
export type PublicComment = typeof PublicComment.Type;

const SCOPE = { access: "read", concepts: ["tasks", "documents"] } as const;

const TARGET =
  "A task id from tasks_list (a Slack List item or a Linear issue), or a Slack canvas: a doc_ id from documents_list or its chcv_…/<file> id.";

export class PublicCommentsApi extends HttpApiGroup.make("comments")
  .add(
    rpcList("comments", "list", {
      scope: SCOPE,
      risk: "read",
      summary: "List comments",
      description: `Comments on a task, oldest first. On a canvas, its comment threads, or one thread's comments with thread. ${TARGET}`,
      item: PublicComment,
      filters: {
        target: PublicId,
        thread: Schema.optional(Schema.String).annotations({
          description: "A canvas thread id from a thread in comments_list.",
        }),
      },
    })
  )
  .add(
    rpc("comments", "create", {
      scope: { access: "write", concepts: ["tasks", "documents"] },
      risk: "outward",
      summary: "Comment",
      description: `Posts a comment as you on a task, visible to everyone who can see it. On a canvas, anchor starts a thread on a passage and thread replies in one. ${TARGET}`,
    })
      .setPayload(
        withBody(
          Schema.Struct({
            target: PublicId,
            anchor: Schema.optional(Schema.NonEmptyTrimmedString).annotations({
              description:
                "Canvas only: text copied from the passage to comment on. Starts a new thread.",
            }),
            thread: Schema.optional(Schema.String).annotations({
              description:
                "Canvas only: a thread id from comments_list. Posts a reply.",
            }),
            ...Body.fields,
          })
        )
      )
      .addSuccess(PublicComment)
  )
  .middleware(AgentAuthentication) {}
