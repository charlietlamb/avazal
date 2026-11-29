import { Array as Arr } from "effect";
import { parseSlack, slackFilePageUrl } from "../refs/parsers/slack";
import {
  EMPTY_VALUE,
  type FieldValue,
  type TaskField,
  type TaskRef,
} from "./tasks";

export const taskFileRef = (fileId: string): TaskRef => ({
  kind: "file",
  url: slackFilePageUrl(fileId),
  label: null,
});

export const taskFileId = (ref: TaskRef): string | null => {
  const parsed = ref.kind === "file" ? parseSlack(ref.url) : null;
  return parsed?._tag === "RemoteFile" ? parsed.fileId : null;
};

export const fileRefsOf = (value: FieldValue | undefined) =>
  value?._tag === "Refs" ? value.refs.filter((ref) => ref.kind === "file") : [];

export const withTaskFiles = (
  value: FieldValue | undefined,
  fileIds: readonly string[]
): FieldValue => ({
  _tag: "Refs",
  refs: Arr.dedupeWith(
    [...fileRefsOf(value), ...fileIds.map(taskFileRef)],
    (left, right) => left.url === right.url
  ),
});

export const withoutTaskFile = (
  value: FieldValue | undefined,
  url: string
): FieldValue => {
  const refs = fileRefsOf(value).filter((ref) => ref.url !== url);
  return refs.length === 0 ? EMPTY_VALUE : { _tag: "Refs", refs };
};

export interface FileLink {
  readonly text: string;
  readonly url: string;
}

export const withFileLinks = (
  value: FieldValue | undefined,
  links: readonly FileLink[]
): FieldValue => ({
  _tag: "Text",
  rich: {
    blocks: [
      ...(value?._tag === "Text" ? value.rich.blocks : []),
      ...links.map((link) => ({
        _tag: "Section" as const,
        inlines: [{ _tag: "Link" as const, ...link }],
      })),
    ],
  },
});

export const withAttachedFiles = (
  field: TaskField | undefined,
  value: FieldValue | undefined,
  fileIds: readonly string[]
): FieldValue =>
  field?.type._tag === "Text"
    ? withFileLinks(
        value,
        fileIds.map((id) => ({ url: slackFilePageUrl(id), text: id }))
      )
    : withTaskFiles(value, fileIds);
