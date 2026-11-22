export type DotSource = (
  context: OffscreenCanvasRenderingContext2D,
  cols: number,
  rows: number
) => void;

export interface DotScreen {
  readonly color: Float32Array;
  readonly flowA: Float32Array;
  readonly flowB: Float32Array;
  readonly lum: Float32Array;
  readonly pixels: ImageData;
  readonly sampler: OffscreenCanvasRenderingContext2D;
  readonly source: DotSource;
  readonly threshold: Float32Array;
}

export const dotScreenKit = () => {
  const CELL = 2;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const LEVEL = 35;
  const DRIFT = 0.2;
  const SPEED = 0.25;
  const CLOUD = 24;
  const MIN_LUM = 8;
  const EXPOSURE = 1.2;
  const SATURATION = 1.25;

  const smoothstep = (value: number) => value * value * (3 - 2 * value);

  const hash = (x: number, y: number, seed: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43_758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };

  const cloud = (
    field: Float32Array,
    cols: number,
    rows: number,
    seed: number
  ) => {
    const width = Math.ceil(cols / CLOUD) + 1;
    const corners = Float64Array.from(
      { length: width * (Math.ceil(rows / CLOUD) + 1) },
      (_, i) => hash(i % width, Math.floor(i / width), seed)
    );
    for (let i = 0; i < field.length; i++) {
      const gx = (i % cols) / CLOUD;
      const gy = Math.floor(i / cols) / CLOUD;
      const corner = Math.floor(gy) * width + Math.floor(gx);
      const fx = smoothstep(gx - Math.floor(gx));
      const fy = smoothstep(gy - Math.floor(gy));
      const top =
        (corners[corner] ?? 0) * (1 - fx) + (corners[corner + 1] ?? 0) * fx;
      const bottom =
        (corners[corner + width] ?? 0) * (1 - fx) +
        (corners[corner + width + 1] ?? 0) * fx;
      field[i] = top * (1 - fy) + bottom * fy;
    }
  };

  const sampleDotScreen = (screen: DotScreen) => {
    const { sampler, source } = screen;
    const { width, height } = screen.pixels;
    sampler.clearRect(0, 0, width, height);
    source(sampler, width, height);
    const cells = sampler.getImageData(0, 0, width, height).data;
    for (let i = 0; i < screen.lum.length; i++) {
      const rgb = cells.subarray(i * 4, i * 4 + 3);
      const lum =
        0.2126 * (rgb[0] ?? 0) +
        0.7152 * (rgb[1] ?? 0) +
        0.0722 * (rgb[2] ?? 0);
      const hue = 1 / Math.max(lum, MIN_LUM);
      for (let c = 0; c < 3; c++) {
        const chroma = lum + ((rgb[c] ?? 0) - lum) * SATURATION;
        screen.color[i * 3 + c] = Math.max(0, chroma * hue);
      }
      screen.lum[i] = (lum * EXPOSURE) / LEVEL;
    }
  };

  const createDotScreen = (
    source: DotSource,
    width: number,
    height: number
  ): DotScreen | null => {
    const cols = Math.ceil(width / CELL);
    const rows = Math.ceil(height / CELL);
    const sampler = new OffscreenCanvas(cols, rows).getContext("2d", {
      willReadFrequently: true,
    });
    if (sampler === null) {
      return null;
    }
    const count = cols * rows;
    const screen = {
      color: new Float32Array(count * 3),
      flowA: new Float32Array(count),
      flowB: new Float32Array(count),
      lum: new Float32Array(count),
      pixels: new ImageData(cols, rows),
      sampler,
      source,
      threshold: new Float32Array(count),
    };
    for (let i = 0; i < count; i++) {
      const x = i % cols;
      const y = Math.floor(i / cols);
      screen.threshold[i] = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
    }
    cloud(screen.flowA, cols, rows, 1);
    cloud(screen.flowB, cols, rows, 2);
    screen.pixels.data.fill(255);
    sampleDotScreen(screen);
    return screen;
  };

  const paintDotScreen = (screen: DotScreen, seconds: number) => {
    const out = screen.pixels.data;
    const a = DRIFT * Math.cos(seconds * SPEED);
    const b = DRIFT * Math.sin(seconds * SPEED);
    for (let i = 0; i < screen.threshold.length; i++) {
      const offset =
        (screen.threshold[i] ?? 0) +
        a * (screen.flowA[i] ?? 0) +
        b * (screen.flowB[i] ?? 0);
      const lum = Math.floor((screen.lum[i] ?? 0) + offset) * LEVEL;
      for (let c = 0; c < 3; c++) {
        out[i * 4 + c] = (screen.color[i * 3 + c] ?? 0) * lum;
      }
    }
    return screen.pixels;
  };

  const showDotScreen = (
    canvas: HTMLCanvasElement,
    source: DotSource,
    time: number
  ) => {
    const parent = canvas.parentElement;
    const context = canvas.getContext("2d");
    const screen =
      parent &&
      createDotScreen(source, parent.clientWidth, parent.clientHeight);
    if (!(screen && context)) {
      return null;
    }
    canvas.width = screen.pixels.width;
    canvas.height = screen.pixels.height;
    canvas.style.width = `${screen.pixels.width * CELL}px`;
    canvas.style.height = `${screen.pixels.height * CELL}px`;
    context.putImageData(paintDotScreen(screen, time / 1000), 0, 0);
    return screen;
  };

  return { paintDotScreen, sampleDotScreen, showDotScreen };
};

export const { paintDotScreen, sampleDotScreen, showDotScreen } =
  dotScreenKit();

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

export const coverAnimation = async (
  src: string,
  signal: AbortSignal
): Promise<DotSource> => {
  const blob = await fetch(src, { signal }).then((response) => response.blob());
  const decoder = new ImageDecoder({
    data: await blob.arrayBuffer(),
    type: blob.type,
  });
  await decoder.tracks.ready;
  const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
  let index = 0;
  let frame = (await decoder.decode({ frameIndex: 0 })).image;
  let timer = 0;
  const wait = () => Math.max(MIN_FRAME_MS, (frame.duration ?? 0) / 1000);
  const advance = async () => {
    index = (index + 1) % count;
    const next = await decoder.decode({ frameIndex: index }).catch(() => null);
    if (next === null || signal.aborted) {
      next?.image.close();
      return;
    }
    frame.close();
    frame = next.image;
    timer = window.setTimeout(advance, wait());
  };
  timer = window.setTimeout(advance, wait());
  const stop = () => {
    window.clearTimeout(timer);
    decoder.close();
    frame.close();
  };
  if (signal.aborted) {
    stop();
  }
  signal.addEventListener("abort", stop);
  return (context, cols, rows) =>
    drawCover(
      context,
      cols,
      rows,
      frame,
      frame.displayWidth,
      frame.displayHeight
    );
};
