import {
  parseSlack,
  slackFilePageUrl,
} from "@avazal/schema/refs/parsers/slack";
import type {
  FieldValue,
  TaskRef,
  TaskRefKind,
} from "@avazal/schema/tasks/tasks";
import { slackConversationUrl } from "@avazal/search/text/slack";
import type { SlackListField } from "../../schemas/surfaces";
import { orEmpty, record } from "../lists/list-values";

const messageRef = (value: unknown): TaskRef | null => {
  const message = record(value);
  const channel = message?.channel_id;
  const ts = message?.ts ?? message?.message_ts;
  return typeof channel === "string" && typeof ts === "string"
    ? {
        kind: "message",
        url: slackConversationUrl("app", channel, ts),
        label: null,
      }
    : null;
};

const fileRef = (fileId: unknown, kind: TaskRef["kind"]): TaskRef | null =>
  typeof fileId === "string" && fileId !== ""
    ? { kind, url: slackFilePageUrl(fileId), label: null }
    : null;

const referenceRef = (value: unknown): TaskRef | null => {
  const entry = record(value);
  if (entry === null) {
    return null;
  }
  if (entry.message !== undefined) {
    return messageRef(entry.message);
  }
  if (entry.file !== undefined) {
    return fileRef(record(entry.file)?.file_id, "file");
  }
  if (entry.canvas_section !== undefined) {
    return fileRef(record(entry.canvas_section)?.canvas_id, "canvas");
  }
  return null;
};

const idOf = (entry: unknown, keys: readonly string[]): string | null => {
  if (typeof entry === "string") {
    return entry === "" ? null : entry;
  }
  const found = keys
    .map((key) => record(entry)?.[key])
    .find(
      (value): value is string => typeof value === "string" && value !== ""
    );
  return found ?? null;
};

const messageEntryRef = (entry: unknown): TaskRef | null => {
  const url = idOf(entry, ["permalink", "value", "url"]);
  return url?.startsWith("https://")
    ? { kind: "message", url, label: null }
    : messageRef(entry);
};

const channelRef = (entry: unknown): TaskRef | null => {
  const channel = idOf(entry, ["channel_id", "id", "value"]);
  return channel === null
    ? null
    : {
        kind: "channel",
        url: slackConversationUrl("app", channel, null),
        label: null,
      };
};

const fileEntryRef =
  (kind: TaskRef["kind"]) =>
  (entry: unknown): TaskRef | null =>
    fileRef(idOf(entry, ["file_id", "canvas_id", "id", "value"]), kind);

const refsOf = (
  entries: readonly unknown[] | undefined,
  toRef: (entry: unknown) => TaskRef | null
): readonly TaskRef[] => (entries ?? []).flatMap((entry) => toRef(entry) ?? []);

export const decodeRefs = (field: SlackListField): FieldValue =>
  orEmpty(
    [
      ...refsOf(field.reference, referenceRef),
      ...refsOf(field.message, messageEntryRef),
      ...refsOf(field.attachment, fileEntryRef("file")),
      ...refsOf(field.canvas, fileEntryRef("canvas")),
      ...refsOf(field.channel, channelRef),
    ],
    (refs) => ({ _tag: "Refs", refs })
  );

const idOfRef = (ref: TaskRef): string | null => {
  const parsed = parseSlack(ref.url);
  if (parsed?._tag === "ChatRef") {
    return parsed.conversation;
  }
  return parsed?._tag === "RemoteFile" ? parsed.fileId : null;
};

export const refIds = (
  value: FieldValue,
  kind: TaskRefKind
): readonly string[] =>
  value._tag === "Refs"
    ? value.refs.flatMap((ref) =>
        ref.kind === kind ? (idOfRef(ref) ?? []) : []
      )
    : [];
