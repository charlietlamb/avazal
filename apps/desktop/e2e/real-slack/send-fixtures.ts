import { fixturePng } from "../../../web/e2e/fixture-png";

export interface SendFixture {
  readonly buffer: Buffer;
  readonly mimeType: string;
  readonly name: string;
}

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
  buffer: fixturePng(640, 480, (x, y) => [x % 256, y % 256, 128]),
});

export const largeImage = (): SendFixture => {
  const next = noise(7);
  return {
    name: "large.png",
    mimeType: "image/png",
    buffer: fixturePng(1200, 800, () => [next(), next(), next()]),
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
