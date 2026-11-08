import {
  type AttachmentPreview,
  type MediaKind,
  NO_PREVIEW,
} from "@/chat/composer/attachments/attachment-preview";

const POSTER_EDGE = 192;
const PROBE_TIMEOUT_MS = 8000;
const POSTER_QUALITY = 0.8;

const withTimeout = <A>(work: Promise<A>) =>
  Promise.race([
    work,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("preview timed out")), PROBE_TIMEOUT_MS)
    ),
  ]);

const imagePreview = async (url: string): Promise<AttachmentPreview> => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return {
    _tag: "Image",
    url,
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
};

const whenVideo = (video: HTMLVideoElement, event: string) =>
  new Promise<void>((resolve, reject) => {
    video.addEventListener(event, () => resolve(), { once: true });
    video.addEventListener("error", () => reject(video.error), { once: true });
  });

const posterOf = (video: HTMLVideoElement) => {
  const scale = Math.min(
    1,
    POSTER_EDGE / Math.min(video.videoWidth, video.videoHeight)
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob === null ? reject(new Error("no frame")) : resolve(blob)),
      "image/jpeg",
      POSTER_QUALITY
    )
  );
};

const videoPreview = async (url: string): Promise<AttachmentPreview> => {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  video.src = url;
  try {
    await whenVideo(video, "loadeddata");
    const duration = Number.isFinite(video.duration) ? video.duration : null;
    if (duration !== null && duration > 0) {
      video.currentTime = Math.min(0.1, duration / 2);
      await whenVideo(video, "seeked");
    }
    const poster = await posterOf(video);
    return {
      _tag: "Video",
      url: URL.createObjectURL(poster),
      durationMs: duration === null ? null : Math.round(duration * 1000),
    };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
};

export const probePreview = async (
  source: Blob,
  media: MediaKind
): Promise<AttachmentPreview> => {
  const url = URL.createObjectURL(source);
  try {
    return await withTimeout(
      media === "image" ? imagePreview(url) : videoPreview(url)
    );
  } catch {
    URL.revokeObjectURL(url);
    return NO_PREVIEW;
  }
};
