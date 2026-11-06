export type MediaKind = "image" | "video";

export type AttachmentPreview =
  | { readonly _tag: "None" }
  | { readonly _tag: "Probing"; readonly media: MediaKind }
  | {
      readonly _tag: "Image";
      readonly height: number;
      readonly url: string;
      readonly width: number;
    }
  | {
      readonly _tag: "Video";
      readonly durationMs: number | null;
      readonly url: string;
    };

export const NO_PREVIEW: AttachmentPreview = { _tag: "None" };

export const mediaKindOf = (mimeType: string): MediaKind | null => {
  if (mimeType.startsWith("image/")) {
    return "image";
  }
  return mimeType.startsWith("video/") ? "video" : null;
};

export const pendingPreview = (mimeType: string): AttachmentPreview => {
  const media = mediaKindOf(mimeType);
  return media === null ? NO_PREVIEW : { _tag: "Probing", media };
};

export const previewUrl = (preview: AttachmentPreview) =>
  preview._tag === "Image" || preview._tag === "Video" ? preview.url : null;

export const revokePreview = (preview: AttachmentPreview) => {
  const url = previewUrl(preview);
  if (url?.startsWith("blob:")) {
    URL.revokeObjectURL(url);
  }
};
