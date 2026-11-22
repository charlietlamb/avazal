import { parseSlackLink } from "@avazal/schema/chat/slack/link";
import type { Task, TaskField, TaskRef } from "@avazal/schema/tasks/tasks";

export const messageOf = (
  task: Task,
  fields: readonly TaskField[]
): TaskRef | null => {
  for (const field of fields) {
    const value = task.values[field.id];
    const ref =
      field.type._tag === "Ref" && value?._tag === "Refs"
        ? value.refs.find((entry) => entry.kind === "message")
        : undefined;
    if (ref !== undefined) {
      return ref;
    }
  }
  return null;
};

export const slackMessageRef = (raw: string): TaskRef | null => {
  const url = raw.trim();
  return parseSlackLink(url)?.message == null
    ? null
    : { kind: "message", url, label: null };
};
