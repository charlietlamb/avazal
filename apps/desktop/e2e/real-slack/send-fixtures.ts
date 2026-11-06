import { crc32, deflateSync } from "node:zlib";

export interface SendFixture {
  readonly buffer: Buffer;
  readonly mimeType: string;
  readonly name: string;
}

const chunk = (type: string, data: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};

const png = (
  width: number,
  height: number,
  pixel: (x: number, y: number) => readonly [number, number, number]
) => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      rows.set(pixel(x, y), row + 1 + x * 3);
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

const noise = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state % 256;
  };
};

export const smallImage = (): SendFixture => ({
  name: "small.png",
  mimeType: "image/png",
  buffer: png(640, 480, (x, y) => [x % 256, y % 256, 128]),
});

export const largeImage = (): SendFixture => {
  const next = noise(7);
  return {
    name: "large.png",
    mimeType: "image/png",
    buffer: png(1200, 800, () => [next(), next(), next()]),
  };
};

export const pdfDocument = (): SendFixture => {
  const next = noise(11);
  const body = Buffer.alloc(200_000);
  for (let index = 0; index < body.length; index++) {
    body[index] = next();
  }
  return {
    name: "notes.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.concat([
      Buffer.from("%PDF-1.4\n"),
      body,
      Buffer.from("\n%%EOF\n"),
    ]),
  };
};
