import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CUSTOM_THEMES } from "./theme-list";
import { THEME_BOOT_SCRIPT, themeMode } from "./themes";

type Rgba = readonly [number, number, number, number];

const ROOT_OPEN = /^:root \{/m;
const BLOCK_CLOSE = /^\}/m;
const HEX = /^#([0-9a-f]{6})$/i;
const RGB = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)%\)$/;
const ALIAS = /^var\((--[\w-]+)\)$/;

const stylesheet = (name: string) =>
  readFileSync(new URL(`../../styles/${name}`, import.meta.url), "utf8");

const declarations = (block: string) =>
  new Map(
    [...block.matchAll(/^\s+(--[\w-]+):\s*([^;]+);/gm)].map((match) => [
      match[1] as string,
      (match[2] as string).trim(),
    ])
  );

const rootTokens = () => {
  const [, root = ""] = stylesheet("theme.css").split(ROOT_OPEN);
  const [block = ""] = root.split(BLOCK_CLOSE);
  return [...declarations(block).keys()].filter((name) => name !== "--radius");
};

const namedThemes = stylesheet("themes.css");
const namedThemeDefaults = stylesheet("themes/named-theme-defaults.css");
const defaultTokens = declarations(namedThemeDefaults);

const themeTokens = (id: string) => {
  const palette = declarations(stylesheet(`themes/${id}.css`));
  return namedThemeDefaults.includes(`:root[data-theme="${id}"]`)
    ? new Map([...defaultTokens, ...palette])
    : palette;
};

const colour = (value: string): Rgba => {
  const hex = HEX.exec(value)?.[1];
  if (hex !== undefined) {
    const channel = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
    return [channel(0), channel(2), channel(4), 1];
  }
  const rgb = RGB.exec(value);
  if (rgb === null) {
    throw new Error(`not a theme colour: ${value}`);
  }
  return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4]) / 100];
};

const over = (top: Rgba, under: Rgba): Rgba => [
  top[0] * top[3] + under[0] * (1 - top[3]),
  top[1] * top[3] + under[1] * (1 - top[3]),
  top[2] * top[3] + under[2] * (1 - top[3]),
  1,
];

const luminance = ([red, green, blue]: Rgba) => {
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
};

const contrast = (one: Rgba, two: Rgba) => {
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return ((light as number) + 0.05) / ((dark as number) + 0.05);
};

const resolver = (tokens: Map<string, string>) => {
  const resolve = (name: string): string => {
    const value = tokens.get(name) ?? "";
    const alias = ALIAS.exec(value)?.[1];
    return alias === undefined ? value : resolve(alias);
  };
  return (name: string) => colour(resolve(name));
};

const SURFACES = ["--panel", "--background", "--raised", "--menu"];
const TEXT = [
  "--ink",
  "--ink-body",
  "--ink-secondary",
  "--ink-muted",
  "--ink-faint",
  "--ink-subtle",
  "--brand-text",
  "--destructive",
  "--file-image-foreground",
  "--file-doc-foreground",
];
const CODE = [
  "plain",
  "keyword",
  "string",
  "function",
  "type",
  "number",
  "comment",
];
const SIGNALS = [
  "--unread",
  "--presence",
  "--success",
  "--warning",
  "--ring",
  "--category-investors",
  "--label-red",
  "--label-orange",
  "--label-yellow",
  "--label-green",
  "--label-teal",
  "--label-blue",
  "--label-violet",
  "--label-pink",
];
const PAIRS = [
  ["--warning-ink", "--warning-surface"],
  ["--attention", "--attention-surface"],
  ["--mention", "--mention-surface"],
  ["--chip-ai-ink", "--chip-ai"],
  ["--chip-waiting-ink", "--chip-waiting"],
  ["--file-pdf-foreground", "--file-pdf"],
  ["--avatar-gray-foreground", "--avatar-gray"],
  ["--avatar-violet-foreground", "--avatar-violet"],
  ["--avatar-green-foreground", "--avatar-green"],
  ["--avatar-amber-foreground", "--avatar-amber"],
  ["--avatar-blue-foreground", "--avatar-blue"],
  ["--avatar-ink", "--avatar-rose"],
  ["--avatar-ink", "--avatar-cobalt"],
  ["--avatar-ink", "--avatar-leaf"],
  ["--avatar-ink", "--avatar-gold"],
  ["--avatar-ink", "--avatar-pink"],
  ["--avatar-ink", "--avatar-teal"],
  ["--primary-foreground", "--brand"],
  ["--ink-menu", "--menu-selected"],
];
const EVENT_MIXES = ["--event-mix-rest", "--event-mix-live"];
const EVENT_LABELS = SIGNALS.filter((name) => name.startsWith("--label-"));

describe.each(
  CUSTOM_THEMES.map((theme) => [theme.id, theme] as const)
)("%s", (id, theme) => {
  const tokens = themeTokens(id);
  const token = resolver(tokens);
  const panel = token("--panel");

  test("defines every token", () => {
    expect(rootTokens().filter((name) => !tokens.has(name))).toEqual([]);
  });

  test("declares its colour scheme and window ground", () => {
    expect(stylesheet(`themes/${id}.css`)).toContain(
      `color-scheme: ${theme.mode};`
    );
    expect(tokens.get("--background")).toBe(theme.swatch.ground);
    expect(tokens.get("--brand")).toBe(theme.swatch.accent);
  });

  test.each(TEXT)("%s is readable on every surface", (name) => {
    for (const surface of SURFACES) {
      const ground = token(surface);
      expect(
        contrast(over(token(name), ground), ground)
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test.each(CODE)("code %s is readable", (name) => {
    const ground = token("--raised");
    expect(contrast(token(`--code-${name}`), ground)).toBeGreaterThanOrEqual(
      4.5
    );
  });

  test.each(SIGNALS)("%s stands out", (name) => {
    expect(contrast(token(name), panel)).toBeGreaterThanOrEqual(3);
  });

  test.each(PAIRS)("%s is readable on %s", (ink, surface) => {
    const ground = over(token(surface), panel);
    expect(contrast(over(token(ink), ground), ground)).toBeGreaterThanOrEqual(
      4.5
    );
  });

  test.each(EVENT_MIXES)("event text is readable at %s", (mix) => {
    const strength = Number.parseFloat(tokens.get(mix) ?? "") / 100;
    for (const label of EVENT_LABELS) {
      const [red, green, blue] = token(label);
      const fill = over([red, green, blue, strength], panel);
      expect(contrast(token("--ink"), fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

test("every custom theme is imported after the defaults and booted before paint", () => {
  const defaults = namedThemes.indexOf("./themes/named-theme-defaults.css");
  expect(defaults).toBeGreaterThanOrEqual(0);
  for (const { id } of CUSTOM_THEMES) {
    expect(namedThemes.indexOf(`./themes/${id}.css`)).toBeGreaterThan(defaults);
    expect(THEME_BOOT_SCRIPT).toContain(`"${id}"`);
  }
});

test("unknown themes read as light, the root default", () => {
  expect(themeMode(undefined)).toBe("light");
  expect(themeMode("dracula")).toBe("dark");
});
