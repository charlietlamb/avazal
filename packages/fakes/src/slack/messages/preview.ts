import type { FakeFile, JsonObject } from "../workspace/workspace-state";
import { versionedUrl } from "./cdn-faults";

export const previewJson = (origin: string, file: FakeFile): JsonObject => {
  const preview = file.preview;
  if (preview === undefined) {
    return {};
  }
  const { thumb } = preview;
  const url = versionedUrl(`${origin}/files-tmb/${file.id}`, file);
  const thumbFields =
    thumb.kind === "video"
      ? {
          thumb_video: url,
          thumb_video_w: thumb.width,
          thumb_video_h: thumb.height,
        }
      : { thumb_480: url, thumb_480_w: thumb.width, thumb_480_h: thumb.height };
  return {
    original_w: preview.width,
    original_h: preview.height,
    ...(preview.tiny === undefined ? {} : { thumb_tiny: preview.tiny }),
    ...thumbFields,
  };
};
