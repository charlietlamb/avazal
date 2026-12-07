import jpeg from "jpeg-js";
import { PNG } from "pngjs";

type Paint = (x: number, y: number) => readonly [number, number, number];

export const png = (size: number, paint: Paint) => {
  const image = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4;
      const [r, g, b] = paint(x, y);
      image.data.set([r, g, b, 255], at);
    }
  }
  return new Uint8Array(PNG.sync.write(image));
};

export const jpg = (size: number, paint: Paint) => {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = paint(x, y);
      data.set([r, g, b, 255], (y * size + x) * 4);
    }
  }
  return new Uint8Array(
    jpeg.encode({ data, width: size, height: size }, 70).data
  );
};

const noise = (seed: number) => (x: number, y: number) =>
  Math.abs(Math.sin(x * 12.9898 + y * 78.233 + seed) * 43_758.5453) % 1;

export const portrait =
  (seed: number): Paint =>
  (x, y) => {
    const scale = 1 / 64;
    const wave =
      Math.sin(x * scale * (3 + seed) + seed) *
      Math.cos(y * scale * (2 + seed));
    const grain = noise(seed)(x, y) * 30;
    const base = 128 + wave * 90 + grain;
    return [base, base * 0.8 + seed * 7, 255 - base] as const;
  };

export const identicon = (size: number) => {
  const cell = size / 5;
  const on = (x: number, y: number) => {
    const column = Math.min(Math.floor(x / cell), 4);
    const mirrored = column > 2 ? 4 - column : column;
    return (mirrored + Math.floor(y / cell)) % 2 === 0;
  };
  return png(size, (x, y) =>
    on(x, y) ? ([120, 190, 80] as const) : ([240, 240, 240] as const)
  );
};

export const letterAvatar = (size: number) =>
  png(size, (x, y) => {
    const stroke =
      Math.abs(x - size / 2) < size / 14 && Math.abs(y - size / 2) < size / 4;
    const edge =
      Math.abs(Math.abs(x - size / 2) - size / 14) < 1 &&
      Math.abs(y - size / 2) < size / 4;
    if (edge) {
      return [180, 140, 200] as const;
    }
    return stroke ? ([255, 255, 255] as const) : ([110, 40, 160] as const);
  });
