import { fromRichTextBlocks } from "@avazal/slack/mapping/rich-text/rich-text";
import { Option, Schema } from "effect";
import type { AppTask } from "@/chat/app-content/app-content";

const SlackTask = Schema.Struct({
  task_id: Schema.String,
  hide_title: Schema.optional(Schema.Boolean),
  title: Schema.String,
  status: Schema.Literal("pending", "in_progress", "complete", "error"),
  details: Schema.optional(Schema.Unknown),
  output: Schema.optional(Schema.Unknown),
  sources: Schema.optional(
    Schema.Array(
      Schema.Struct({
        type: Schema.Literal("url"),
        url: Schema.String,
        text: Schema.optional(Schema.String),
      })
    )
  ),
});
export const SlackPlan = Schema.Struct({
  type: Schema.Literal("plan"),
  title: Schema.String,
  tasks: Schema.Array(SlackTask),
});
export const SlackTaskCard = Schema.Struct({
  type: Schema.Literal("task_card"),
  ...SlackTask.fields,
});

const rich = (block: unknown) => Option.getOrNull(fromRichTextBlocks([block]));
export const planTask = (task: typeof SlackTask.Type): AppTask => ({
  id: task.task_id,
  ...(task.hide_title ? { hideTitle: true } : {}),
  title: task.title,
  status: task.status,
  details: rich(task.details),
  output: rich(task.output),
  sources: {
    blocks:
      task.sources?.map(({ url, text }) => ({
        _tag: "Section",
        inlines: [{ _tag: "Link", url, ...(text ? { text } : {}) }],
      })) ?? [],
  },
});
