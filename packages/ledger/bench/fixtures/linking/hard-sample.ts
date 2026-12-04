const slot = /\{(\w+)\}/g;
const separators = /[^a-z0-9]+/g;
const edges = /^-|-$/g;

export const sample = (index: number, salt: number, size: number) =>
  Bun.hash.xxHash32(String(index), salt) % size;

export const choose = <Item>(
  items: readonly Item[],
  index: number,
  salt: number
): Item => items[sample(index, salt, items.length)] as Item;

export const fill = (template: string, values: Record<string, string>) =>
  template.replace(slot, (_, name: string) => values[name] ?? "");

export const hex = (seed: string, length: number) => {
  let out = "";
  for (let round = 0; out.length < length; round++) {
    out += Bun.hash.xxHash32(seed, round).toString(16).padStart(8, "0");
  }
  return out.slice(0, length);
};

export const uuid = (seed: string) => {
  const digits = hex(seed, 32);
  return [
    digits.slice(0, 8),
    digits.slice(8, 12),
    `4${digits.slice(13, 16)}`,
    `a${digits.slice(17, 20)}`,
    digits.slice(20, 32),
  ].join("-");
};

export const lowerFirst = (text: string) =>
  `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

export const upperFirst = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export const slugify = (text: string) =>
  text.toLowerCase().replace(separators, "-").replace(edges, "").slice(0, 60);
