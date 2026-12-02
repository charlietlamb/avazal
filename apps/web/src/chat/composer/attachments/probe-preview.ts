import {
  type AttachmentPreview,
  type MediaKind,
  NO_PREVIEW,
} from "@/chat/composer/attachments/attachment-preview";

const POSTER_EDGE = 192;
const PROBE_TIMEOUT_MS = 8000;
const POSTER_QUALITY = 0.8;

const withTimeout = async <A>(work: (signal: AbortSignal) => Promise<A>) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const timeout = new Promise<never>((_, reject) => {
    controller.signal.addEventListener(
      "abort",
      () => reject(controller.signal.reason),
      { once: true }
    );
  });
  try {
    return await Promise.race([work(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
};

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

const whenVideo = (
  video: HTMLVideoElement,
  event: string,
  signal: AbortSignal
) =>
  new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const cleanup = () => {
      video.removeEventListener(event, loaded);
      video.removeEventListener("error", failed);
      signal.removeEventListener("abort", aborted);
    };
    const loaded = () => {
      cleanup();
      resolve();
    };
    const failed = () => {
      cleanup();
      reject(video.error);
    };
    const aborted = () => {
      cleanup();
      reject(signal.reason);
    };
    video.addEventListener(event, loaded);
    video.addEventListener("error", failed);
    signal.addEventListener("abort", aborted);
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

const videoPreview = async (url: string, signal: AbortSignal) => {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  video.src = url;
  try {
    await whenVideo(video, "loadeddata", signal);
    const duration = Number.isFinite(video.duration) ? video.duration : null;
    if (duration !== null && duration > 0) {
      video.currentTime = Math.min(0.1, duration / 2);
      await whenVideo(video, "seeked", signal);
    }
    const poster = await posterOf(video);
    return {
      poster,
      durationMs: duration === null ? null : Math.round(duration * 1000),
    };
  } finally {
    video.removeAttribute("src");
    video.load();
  }
};

export const probePreview = async (
  source: Blob,
  media: MediaKind
): Promise<AttachmentPreview> => {
  const url = URL.createObjectURL(source);
  if (media === "image") {
    try {
      return await withTimeout(() => imagePreview(url));
    } catch {
      URL.revokeObjectURL(url);
      return NO_PREVIEW;
    }
  }
  try {
    const { durationMs, poster } = await withTimeout((signal) =>
      videoPreview(url, signal)
    );
    return { _tag: "Video", durationMs, url: URL.createObjectURL(poster) };
  } catch {
    return NO_PREVIEW;
  } finally {
    URL.revokeObjectURL(url);
  }
};
