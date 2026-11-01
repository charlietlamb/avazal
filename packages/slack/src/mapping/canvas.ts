import type { SurfaceFile } from "../schemas/surfaces";
import { nonEmpty, toId } from "./ids";
import { epochSecondsToDate } from "./ts";

const CANVAS_TYPES: ReadonlySet<string> = new Set(["canvas", "quip"]);
const LIST_TYPES: ReadonlySet<string> = new Set(["list"]);

export const isCanvas = (file: SurfaceFile) =>
  CANVAS_TYPES.has(file.filetype ?? "") || CANVAS_TYPES.has(file.mode ?? "");

export const isList = (file: SurfaceFile) =>
  LIST_TYPES.has(file.filetype ?? "") || LIST_TYPES.has(file.mode ?? "");

export const knownTitle = (file: SurfaceFile) =>
  nonEmpty(file.title) ?? nonEmpty(file.name);

export const surfaceTitle = (file: SurfaceFile) =>
  knownTitle(file) ?? "Untitled";

export const canvasMeta = (file: SurfaceFile) => ({
  title: surfaceTitle(file),
  editedBy: toId(file.last_editor ?? file.user),
  editedAt:
    file.updated === undefined || file.updated <= 0
      ? null
      : epochSecondsToDate(file.updated),
});

export const canvasDownloadUrl = (file: SurfaceFile) =>
  file.url_private_download ?? file.url_private;
