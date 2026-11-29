import { Schema } from "effect";
import type { ObjectRef } from "./object-ref";
import type { ObjectSummary, SummaryOf } from "./object-summary";

export const ViewableKind = Schema.Literal("canvas", "todo");
export type ViewableKind = typeof ViewableKind.Type;

export const ViewableId = Schema.TemplateLiteral(
  ViewableKind,
  "_",
  Schema.String
);
export type ViewableId = typeof ViewableId.Type;

export type ViewableSummary = SummaryOf<"File"> | SummaryOf<"List">;

const SEPARATOR = "_";
const FILE = /^F[A-Z0-9]+$/;
const RECORD = /^Rec[A-Z0-9]+$/;

export const viewableRef = (id: string): ObjectRef | null => {
  const [kind, fileId = "", item, ...rest] = id.split(SEPARATOR);
  if (!FILE.test(fileId) || rest.length > 0) {
    return null;
  }
  if (kind === "canvas" && item === undefined) {
    return { _tag: "RemoteFile", provider: "slack", fileId };
  }
  return kind === "todo" && item !== undefined && RECORD.test(item)
    ? { _tag: "ChatList", fileId, item }
    : null;
};

export const viewableIdOf = (summary: ObjectSummary): ViewableId | null => {
  if (summary._tag === "File" && summary.kind === "canvas") {
    return `canvas${SEPARATOR}${summary.fileId}`;
  }
  return summary._tag === "List" && summary.item !== null
    ? `todo${SEPARATOR}${summary.fileId}${SEPARATOR}${summary.item}`
    : null;
};

export const viewableKindOf = (id: ViewableId): ViewableKind =>
  id.slice(0, id.indexOf(SEPARATOR)) as ViewableKind;

export const viewablePath = (workspace: string, id: string) =>
  `/${encodeURIComponent(workspace)}/v/${id}`;

export const VIEWABLE_PATH = /^\/([^/]+)\/v\/([^/]+)$/;
