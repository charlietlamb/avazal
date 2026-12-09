import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const source = `${publicDir}favicon.svg`;
const svg = readFileSync(source);
const square = Buffer.from(svg.toString().replace(/ rx="[^"]*"/, ""));
const ICO_SIZES = [16, 32, 48];

const png = (input: Buffer, size: number) =>
  sharp(input, { density: 384 }).resize(size, size).png().toBuffer();

const ico = (images: Buffer[], sizes: number[]) => {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((image, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(sizes[index] % 256, entry);
    header.writeUInt8(sizes[index] % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(image.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  });
  return Buffer.concat([header, ...images]);
};

writeFileSync(
  `${publicDir}favicon.ico`,
  ico(await Promise.all(ICO_SIZES.map((size) => png(svg, size))), ICO_SIZES)
);
writeFileSync(`${publicDir}apple-touch-icon.png`, await png(square, 180));
writeFileSync(`${publicDir}icon.png`, await png(svg, 512));
copyFileSync(
  source,
  fileURLToPath(new URL("../../docs/favicon.svg", import.meta.url))
);
