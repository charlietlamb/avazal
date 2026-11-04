export type RawStyles = Readonly<Record<string, string | number>>;

type Rgba = readonly [number, number, number, number];

const HEX = /^#([0-9a-f]{3,8})$/i;
const FUNCTION = /^(rgba?|color|oklab|oklch)\((.*)\)$/i;
const SEPARATOR = /[\s,/]+/;
const WHITESPACE = /\s+/;
const BORDER_TOKEN = /\S+\([^)]*\)|\S+/g;
const LENGTH = /^[\d.]+(px)?$/;
const MAX_CHANNEL = 255;
const HEX_RADIX = 16;
const SHORT_HEX = 4;
const PERCENT = 100;
const DEGREES = 180;

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

const parseNumber = (raw: string, percentScale: number): number =>
  raw.endsWith("%")
    ? (Number(raw.slice(0, -1)) / PERCENT) * percentScale
    : Number(raw);

const parseAlpha = (raw: string | undefined): number =>
  raw === undefined ? 1 : parseNumber(raw, 1);

const linearToSrgb = (value: number): number => {
  const abs = Math.abs(value);
  const encoded =
    abs <= 0.003_130_8 ? abs * 12.92 : 1.055 * abs ** (1 / 2.4) - 0.055;
  return Math.sign(value) * encoded;
};

const oklabToRgb = (
  l: number,
  a: number,
  b: number
): [number, number, number] => {
  const lp = (l + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
  const mp = (l - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
  const sp = (l - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
  return [
    linearToSrgb(
      4.076_741_662_1 * lp - 3.307_711_591_3 * mp + 0.230_969_929_2 * sp
    ),
    linearToSrgb(
      -1.268_438_004_6 * lp + 2.609_757_401_1 * mp - 0.341_319_396_5 * sp
    ),
    linearToSrgb(
      -0.004_196_086_3 * lp - 0.703_418_614_7 * mp + 1.707_614_701 * sp
    ),
  ];
};

const parseHex = (digits: string): Rgba | null => {
  const expanded =
    digits.length <= SHORT_HEX
      ? [...digits].map((digit) => `${digit}${digit}`).join("")
      : digits;
  if (expanded.length !== 6 && expanded.length !== 8) {
    return null;
  }
  const channel = (index: number): number =>
    Number.parseInt(expanded.slice(index * 2, index * 2 + 2), HEX_RADIX) /
    MAX_CHANNEL;
  return [
    channel(0),
    channel(1),
    channel(2),
    expanded.length === 8 ? channel(3) : 1,
  ];
};

const parseFunction = (name: string, body: string): Rgba | null => {
  const parts = body.trim().split(SEPARATOR).filter(Boolean);
  const lower = name.toLowerCase();
  if (lower === "rgb" || lower === "rgba") {
    const [r, g, b, a] = parts;
    return [
      parseNumber(r ?? "0", MAX_CHANNEL) / MAX_CHANNEL,
      parseNumber(g ?? "0", MAX_CHANNEL) / MAX_CHANNEL,
      parseNumber(b ?? "0", MAX_CHANNEL) / MAX_CHANNEL,
      parseAlpha(a),
    ];
  }
  if (lower === "color") {
    const [space, r, g, b, a] = parts;
    if (space !== "srgb") {
      return null;
    }
    return [
      parseNumber(r ?? "0", 1),
      parseNumber(g ?? "0", 1),
      parseNumber(b ?? "0", 1),
      parseAlpha(a),
    ];
  }
  if (lower === "oklab") {
    const [l, a, b, alpha] = parts;
    const [r, g, bl] = oklabToRgb(
      parseNumber(l ?? "0", 1),
      parseNumber(a ?? "0", 0.4),
      parseNumber(b ?? "0", 0.4)
    );
    return [r, g, bl, parseAlpha(alpha)];
  }
  const [l, c, h, alpha] = parts;
  const chroma = parseNumber(c ?? "0", 0.4);
  const hue = (Number.parseFloat(h ?? "0") * Math.PI) / DEGREES;
  const [r, g, b] = oklabToRgb(
    parseNumber(l ?? "0", 1),
    chroma * Math.cos(hue),
    chroma * Math.sin(hue)
  );
  return [r, g, b, parseAlpha(alpha)];
};

const toHex = (value: number): string =>
  Math.round(clamp(value) * MAX_CHANNEL)
    .toString(HEX_RADIX)
    .padStart(2, "0")
    .toUpperCase();

export const normalizeColor = (raw: string): string => {
  const value = raw.trim();
  if (value === "transparent") {
    return "#00000000";
  }
  const hex = HEX.exec(value);
  const fn = FUNCTION.exec(value);
  let rgba: Rgba | null = null;
  if (hex?.[1] !== undefined) {
    rgba = parseHex(hex[1]);
  } else if (fn?.[1] !== undefined && fn[2] !== undefined) {
    rgba = parseFunction(fn[1], fn[2]);
  }
  if (rgba === null) {
    return value;
  }
  const [r, g, b, a] = rgba;
  const base = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  return toHex(a) === "FF" ? base : `${base}${toHex(a)}`;
};

const px = (value: number): string => `${Math.round(value * 100) / 100}px`;

const toPx = (raw: string | number | undefined, fontSize = 0): number => {
  if (raw === undefined) {
    return 0;
  }
  if (typeof raw === "number") {
    return raw;
  }
  const value = raw.trim();
  if (value.endsWith("px")) {
    return Number.parseFloat(value);
  }
  if (value.endsWith("%")) {
    return (Number.parseFloat(value) / PERCENT) * fontSize;
  }
  if (value.endsWith("em")) {
    return Number.parseFloat(value) * fontSize;
  }
  const numeric = Number.parseFloat(value);
  return Number.isNaN(numeric) ? 0 : numeric * (fontSize || 1);
};

const collapseSides = (sides: readonly string[]): string =>
  sides.every((side) => side === sides[0]) ? (sides[0] ?? "") : sides.join(" ");

const expandShorthand = (raw: string): [string, string, string, string] => {
  const parts = raw.trim().split(WHITESPACE);
  const [top = "0px", right = top, bottom = top, left = right] = parts;
  return [top, right, bottom, left];
};

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;
const CORNERS = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"] as const;

const str = (value: string | number | undefined): string | undefined =>
  value === undefined ? undefined : String(value);

const paddingOf = (styles: RawStyles): string | undefined => {
  const keys = Object.keys(styles).filter((key) => key.startsWith("padding"));
  if (keys.length === 0) {
    return;
  }
  const sides = expandShorthand(str(styles.padding) ?? "0px");
  const block = str(styles.paddingBlock);
  const inline = str(styles.paddingInline);
  if (block !== undefined) {
    const [start, end = start] = block.split(WHITESPACE);
    sides[0] = start ?? "0px";
    sides[2] = end ?? "0px";
  }
  if (inline !== undefined) {
    const [start, end = start] = inline.split(WHITESPACE);
    sides[3] = start ?? "0px";
    sides[1] = end ?? "0px";
  }
  SIDES.forEach((side, index) => {
    const value = str(styles[`padding${side}`]);
    if (value !== undefined) {
      sides[index] = value;
    }
  });
  return collapseSides(sides.map((side) => px(toPx(side))));
};

const radiusOf = (styles: RawStyles): string | undefined => {
  const keys = Object.keys(styles).filter(
    (key) => key.startsWith("border") && key.endsWith("Radius")
  );
  if (keys.length === 0) {
    return;
  }
  const corners = expandShorthand(str(styles.borderRadius) ?? "0px");
  CORNERS.forEach((corner, index) => {
    const value = str(styles[`border${corner}Radius`]);
    if (value !== undefined) {
      corners[index] = value;
    }
  });
  return collapseSides(corners.map((corner) => px(toPx(corner))));
};

interface BorderSide {
  color: string;
  width: number;
}

const parseBorderShorthand = (raw: string): BorderSide => {
  const tokens = raw.match(BORDER_TOKEN) ?? [];
  let width = 0;
  let color = "";
  for (const token of tokens) {
    if (LENGTH.test(token)) {
      width = Number.parseFloat(token);
    } else if (
      !["solid", "dashed", "dotted", "none", "double"].includes(token)
    ) {
      color = token;
    }
  }
  return { width, color };
};

const bordersOf = (
  styles: RawStyles
): { borderWidth?: string; borderColor?: string } => {
  const keys = Object.keys(styles).filter(
    (key) => key.startsWith("border") && !key.endsWith("Radius")
  );
  if (keys.length === 0) {
    return {};
  }
  const sides: BorderSide[] = SIDES.map(() => ({ width: 0, color: "" }));
  const all = str(styles.border);
  if (all !== undefined) {
    const parsed = parseBorderShorthand(all);
    for (const side of sides) {
      side.width = parsed.width;
      side.color = parsed.color;
    }
  }
  const allWidth = str(styles.borderWidth);
  if (allWidth !== undefined) {
    expandShorthand(allWidth).forEach((value, index) => {
      const side = sides[index];
      if (side) {
        side.width = toPx(value);
      }
    });
  }
  const allColor = str(styles.borderColor);
  if (allColor !== undefined) {
    for (const side of sides) {
      side.color = allColor;
    }
  }
  SIDES.forEach((name, index) => {
    const side = sides[index];
    if (side === undefined) {
      return;
    }
    const shorthand = str(styles[`border${name}`]);
    if (shorthand !== undefined) {
      const parsed = parseBorderShorthand(shorthand);
      side.width = parsed.width;
      side.color = parsed.color;
    }
    const width = str(styles[`border${name}Width`]);
    if (width !== undefined) {
      side.width = toPx(width);
    }
    const color = str(styles[`border${name}Color`]);
    if (color !== undefined) {
      side.color = color;
    }
    const style = str(styles[`border${name}Style`]);
    if (style === "none") {
      side.width = 0;
    }
  });
  const borderWidth = collapseSides(sides.map((side) => px(side.width)));
  const colored = sides
    .filter((side) => side.width > 0 && side.color !== "")
    .map((side) => normalizeColor(side.color));
  return colored.length > 0
    ? { borderWidth, borderColor: collapseSides(colored) }
    : { borderWidth };
};

export const normalizeStyles = (styles: RawStyles): Record<string, string> => {
  const result: Record<string, string> = {};
  const color = str(styles.color);
  if (color !== undefined) {
    result.color = normalizeColor(color);
  }
  const background = str(styles.backgroundColor);
  if (background !== undefined) {
    result.backgroundColor = normalizeColor(background);
  }
  const fontSize = toPx(styles.fontSize);
  if (styles.fontSize !== undefined) {
    result.fontSize = px(fontSize);
  }
  if (styles.fontWeight !== undefined) {
    result.fontWeight = String(Number(styles.fontWeight));
  }
  const lineHeight = str(styles.lineHeight);
  if (lineHeight !== undefined) {
    result.lineHeight =
      lineHeight === "normal" ? "normal" : px(toPx(lineHeight, fontSize));
  }
  const radius = radiusOf(styles);
  if (radius !== undefined) {
    result.borderRadius = radius;
  }
  Object.assign(result, bordersOf(styles));
  const padding = paddingOf(styles);
  if (padding !== undefined) {
    result.padding = padding;
  }
  return result;
};

export const TEXT_STYLE_KEYS: readonly string[] = [
  "color",
  "fontSize",
  "fontWeight",
  "lineHeight",
];
