import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const icons = fileURLToPath(new URL("../icons/", import.meta.url));
const CANVAS = 1024;
const TILE = { inset: 100, size: 824 };
const CORNER = 0.225;
const EMERALD = { top: "#14c48b", bottom: "#04603f" };
const SHADOW = { blur: 18, offset: 12, opacity: 0.32 };
const ICNS_SIZES = [
  ["ic07", 128],
  ["ic08", 256],
  ["ic09", 512],
  ["ic10", 1024],
];

const tileShape = () => {
  const { inset, size } = TILE;
  const radius = size * CORNER;
  return `<rect x="${inset}" y="${inset}" width="${size}" height="${size}" rx="${radius}"`;
};

const mark = readFileSync(`${icons}icon.icon/Assets/mark.svg`, "utf8")
  .replace(/^<svg[^>]*>/, "")
  .replace(/<\/svg>\s*$/, "");

const scale = TILE.size / CANVAS;
const tile = tileShape();

const svg = (body) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS} ${CANVAS}" width="${CANVAS}" height="${CANVAS}">${body}</svg>`
  );

const face = svg(`
<defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="${EMERALD.top}"/><stop offset="1" stop-color="${EMERALD.bottom}"/>
</linearGradient></defs>
${tile} fill="url(#fill)"/>
<g transform="translate(${TILE.inset} ${TILE.inset}) scale(${scale})">${mark}</g>`);

const shadow = await sharp(
  svg(
    `${tile} fill="#000" fill-opacity="${SHADOW.opacity}" transform="translate(0 ${SHADOW.offset})"/>`
  )
)
  .blur(SHADOW.blur)
  .png()
  .toBuffer();

const icon = await sharp(shadow)
  .composite([{ input: await sharp(face).png().toBuffer() }])
  .png()
  .toBuffer();

const entry = async ([type, size]) => {
  const png = await sharp(icon).resize(size, size).png().toBuffer();
  const header = Buffer.alloc(8);
  header.write(type, 0, "ascii");
  header.writeUInt32BE(png.length + 8, 4);
  return Buffer.concat([header, png]);
};

const body = Buffer.concat(await Promise.all(ICNS_SIZES.map(entry)));
const header = Buffer.alloc(8);
header.write("icns", 0, "ascii");
header.writeUInt32BE(body.length + 8, 4);

writeFileSync(`${icons}icon-demo.png`, icon);
writeFileSync(`${icons}icon-demo.icns`, Buffer.concat([header, body]));
