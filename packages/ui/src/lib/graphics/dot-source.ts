import type { DotSource } from "@avazal/ui/lib/graphics/dot-screen";

const drawCover = (
  context: OffscreenCanvasRenderingContext2D,
  cols: number,
  rows: number,
  image: CanvasImageSource,
  width: number,
  height: number
) => {
  const scale = Math.max(cols / width, rows / height);
  const w = width * scale;
  const h = height * scale;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (cols - w) / 2, (rows - h) / 2, w, h);
};

export const coverImage =
  (image: HTMLImageElement): DotSource =>
  (context, cols, rows) =>
    drawCover(
      context,
      cols,
      rows,
      image,
      image.naturalWidth,
      image.naturalHeight
    );

const MIN_FRAME_MS = 20;

class DitherImageUnavailable extends Error {
  override readonly name = "DitherImageUnavailable";

  readonly status: number;

  constructor(status: number) {
    super(`Could not load dither image: ${status}`);
    this.status = status;
  }
}

export const coverAnimation = async (
  src: string,
  signal: AbortSignal
): Promise<DotSource> => {
  const response = await fetch(src, { signal });
  if (!response.ok) {
    throw new DitherImageUnavailable(response.status);
  }
  const blob = await response.blob();
  const data = await blob.arrayBuffer();
  signal.throwIfAborted();

  const decoder = new ImageDecoder({ data, type: blob.type });
  let frame: VideoFrame | undefined;
  let timer: number | undefined;
  const stop = () => {
    signal.removeEventListener("abort", stop);
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
    decoder.close();
    frame?.close();
    frame = undefined;
  };
  signal.addEventListener("abort", stop, { once: true });

  try {
    await decoder.tracks.ready;
    signal.throwIfAborted();
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
    const first = await decoder.decode({ frameIndex: 0 });
    if (signal.aborted) {
      first.image.close();
      signal.throwIfAborted();
    }
    frame = first.image;

    let index = 0;
    const schedule = (current: VideoFrame) => {
      timer = window.setTimeout(
        advance,
        Math.max(MIN_FRAME_MS, (current.duration ?? 0) / 1000)
      );
    };
    const advance = async () => {
      index = (index + 1) % count;
      const next = await decoder
        .decode({ frameIndex: index })
        .catch(() => null);
      if (next === null || signal.aborted) {
        next?.image.close();
        return;
      }
      frame?.close();
      frame = next.image;
      schedule(frame);
    };
    schedule(frame);
    return (context, cols, rows) => {
      if (frame !== undefined) {
        drawCover(
          context,
          cols,
          rows,
          frame,
          frame.displayWidth,
          frame.displayHeight
        );
      }
    };
  } catch (error) {
    if (!signal.aborted) {
      stop();
    }
    throw error;
  }
};
