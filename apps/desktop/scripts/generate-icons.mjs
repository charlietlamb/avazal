import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const icons = fileURLToPath(new URL("../icons/", import.meta.url));
const CANVAS = 1024;
const TILE = { inset: 100, size: 824 };
const CORNER = 0.225;
const SHADOW = { blur: 18, offset: 12, opacity: 0.32 };
const VARIANTS = [
  { name: "legacy", top: "#3d33f5", bottom: "#0900a9" },
  { name: "dev", top: "#f19f5d", bottom: "#b34a22" },
  { name: "demo", top: "#14c48b", bottom: "#04603f", png: true },
];
const ICNS_SIZES = [
  ["ic11", 32],
  ["ic12", 64],
  ["ic07", 128],
  ["ic13", 256],
  ["ic08", 256],
  ["ic14", 512],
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

const face = ({ top, bottom }) =>
  svg(`
<defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>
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

const render = async (variant) =>
  sharp(shadow)
    .composite([{ input: await sharp(face(variant)).png().toBuffer() }])
    .png()
    .toBuffer();

const entry = async (icon, [type, size]) => {
  const png = await sharp(icon).resize(size, size).png().toBuffer();
  const header = Buffer.alloc(8);
  header.write(type, 0, "ascii");
  header.writeUInt32BE(png.length + 8, 4);
  return Buffer.concat([header, png]);
};

const icns = async (icon) => {
  const body = Buffer.concat(
    await Promise.all(ICNS_SIZES.map((size) => entry(icon, size)))
  );
  const header = Buffer.alloc(8);
  header.write("icns", 0, "ascii");
  header.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([header, body]);
};

for (const variant of VARIANTS) {
  const icon = await render(variant);
  writeFileSync(`${icons}icon-${variant.name}.icns`, await icns(icon));
  if (variant.png) {
    writeFileSync(`${icons}icon-${variant.name}.png`, icon);
  }
}
