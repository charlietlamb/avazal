import { isObjectId } from "./object-id";
import type { ObjectRef } from "./object-ref";
import type { ObjectSummary, SummaryOf } from "./object-summary";

export type ViewableKind = "canvas" | "todo" | SummaryOf<"Artifact">["kind"];

export type ViewableId = `${"canvas" | "todo" | "aart"}_${string}`;

export type ViewableSummary =
  | SummaryOf<"File">
  | SummaryOf<"List">
  | SummaryOf<"Artifact">;

const SEPARATOR = "_";
const FILE = /^F[A-Z0-9]+$/;
const RECORD = /^Rec[A-Z0-9]+$/;
const ARTIFACT = /^aart_[a-z0-9]+$/;

const artifactRef = (id: string): ObjectRef | null =>
  ARTIFACT.test(id) && isObjectId(id)
    ? { _tag: "Avazal", id, message: null, thread: null }
    : null;

export const viewableRef = (id: string): ObjectRef | null => {
  const [kind, fileId = "", item, ...rest] = id.split(SEPARATOR);
  if (kind === "aart") {
    return artifactRef(id);
  }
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
  if (summary._tag === "Artifact") {
    return summary.id;
  }
  if (summary._tag === "File" && summary.kind === "canvas") {
    return `canvas${SEPARATOR}${summary.fileId}`;
  }
  return summary._tag === "List" && summary.item !== null
    ? `todo${SEPARATOR}${summary.fileId}${SEPARATOR}${summary.item}`
    : null;
};

export const viewablePath = (workspace: string, id: string) =>
  `/${encodeURIComponent(workspace)}/v/${id}`;

export const VIEWABLE_PATH = /^\/([^/]+)\/v\/([^/]+)$/;
