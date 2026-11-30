import type { ChatChangeOf } from "@avazal/chat/domain/changes";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile, FileMode } from "@avazal/schema/chat/messages/message";
import type { SlackFile } from "../../schemas/messages/file";
import { epochSecondsToDate } from "../ts";
import { tinyThumbJpeg } from "./tiny-thumb";

const MODES: Readonly<Record<string, FileMode>> = {
  hosted: "hosted",
  snippet: "snippet",
  post: "snippet",
  canvas: "canvas",
  quip: "canvas",
  list: "list",
  external: "remote",
  remote: "remote",
  huddle_notes: "huddle_notes",
};

const isCount = (value: number | undefined): value is number =>
  value !== undefined && Number.isInteger(value) && value >= 0;

const imageSize = (file: SlackFile): ChatFile["imageSize"] => {
  if (isCount(file.original_w) && isCount(file.original_h)) {
    return { width: file.original_w, height: file.original_h };
  }
  return isCount(file.thumb_video_w) && isCount(file.thumb_video_h)
    ? { width: file.thumb_video_w, height: file.thumb_video_h }
    : null;
};

const mode = (file: SlackFile): FileMode =>
  file.is_external === true ? "remote" : (MODES[file.mode ?? ""] ?? "hosted");

const chatFile = (id: ExternalId, file: SlackFile, seenAt: Date): ChatFile => ({
  id,
  name: file.name ?? file.title ?? id,
  title: file.title ?? null,
  mimeType: file.mimetype ?? null,
  fileType: file.filetype ?? null,
  mode: mode(file),
  size: isCount(file.size) ? file.size : null,
  imageSize: imageSize(file),
  preview: tinyThumbJpeg(file.thumb_tiny),
  durationMs: isCount(file.duration_ms) ? file.duration_ms : null,
  access: file.file_access === "check_file_info" ? "check" : "ok",
  deletedAt: file.mode === "tombstone" ? seenAt : null,
  editedAt:
    file.updated === undefined || file.updated <= 0
      ? null
      : epochSecondsToDate(file.updated),
});

export const fileUpserted = (
  id: ExternalId,
  file: SlackFile,
  seenAt: Date
): ChatChangeOf<"FileUpserted"> => ({
  _tag: "FileUpserted",
  file: chatFile(id, file, seenAt),
  source: {
    url: file.url_private ?? file.url_private_download ?? null,
    thumbUrl:
      file.thumb_720 ??
      file.thumb_480 ??
      file.thumb_360 ??
      file.thumb_video ??
      null,
  },
});
