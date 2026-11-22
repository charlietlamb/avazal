import { parseSlackLink } from "@avazal/schema/chat/slack/link";
import { parseSlack } from "@avazal/schema/refs/parsers/slack";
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

const slackFileRef = (raw: string): TaskRef | null => {
  const url = raw.trim();
  return parseSlack(url)?._tag === "RemoteFile"
    ? { kind: "file", url, label: null }
    : null;
};

const PASTE = {
  message: {
    parse: slackMessageRef,
    hint: "Paste a Slack message link",
    invalid: "That isn't a Slack message link",
  },
  file: {
    parse: slackFileRef,
    hint: "Paste a Slack file link",
    invalid: "That isn't a Slack file link",
  },
} as const;

export const refPaste = (field: TaskField) =>
  field.type._tag === "Ref" && field.type.accepts !== "message"
    ? PASTE.file
    : PASTE.message;
