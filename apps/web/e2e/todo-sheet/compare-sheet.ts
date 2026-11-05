import { readFileSync } from "node:fs";
import type { SpecBox } from "../design/artboards";
import { normalizeColor } from "../design/styles";
import type { CapturedStyles, SheetElement } from "./capture-sheet";

export const DOCS_DIR = new URL(
  "../../../../docs/design/todo-sheet/",
  import.meta.url
).pathname;

interface BoardElement {
  readonly box: SpecBox;
  readonly index: number;
  readonly key: string;
  readonly styles: Readonly<Record<string, string>>;
}

export interface BoardSpec {
  readonly elements: readonly BoardElement[];
  readonly height: number;
  readonly width: number;
}

export interface Mismatch {
  readonly actual: string;
  readonly expected: string;
  readonly index: number;
  readonly key: string;
  readonly property: string;
}

const BOX_TOLERANCE = 1;
const TOKEN = /var\(--color-([a-z0-9-]+?)(?:-dark)?\)/g;
const SHADOW_SPLIT = /,(?![^(]*\))/;
const SPACES = /\s+/;
const SHADOW_COLOR = /(rgba?\([^)]*\)|#[0-9a-f]{3,8})/i;
const FULL_RADIUS = 999;

export const readBoardSpec = (slug: string): BoardSpec =>
  JSON.parse(
    readFileSync(`${DOCS_DIR}${slug}.boxes.json.txt`, "utf8")
  ) as BoardSpec;

export const tokensOf = (spec: BoardSpec): readonly string[] => [
  ...new Set(
    spec.elements.flatMap((element) =>
      Object.values(element.styles).flatMap((value) =>
        [...String(value).matchAll(TOKEN)].map((match) => match[1] ?? "")
      )
    )
  ),
];

const resolveTokens = (value: string, tokens: Record<string, string>) =>
  value.replace(TOKEN, (_, name: string) => tokens[name] ?? name);

const shadowOf = (raw: string): string =>
  raw === "none"
    ? "none"
    : raw
        .split(SHADOW_SPLIT)
        .map((part) => {
          const color = SHADOW_COLOR.exec(part)?.[1];
          const rest = part
            .replace(color ?? "", "")
            .trim()
            .split(SPACES)
            .filter(Boolean)
            .join(" ");
          return {
            color: color === undefined ? "" : normalizeColor(color),
            rest,
          };
        })
        .filter(
          (shadow) =>
            !(
              (shadow.color.endsWith("00") && shadow.color.length === 9) ||
              shadow.rest.startsWith("0px 0px 0px 0px")
            )
        )
        .map((shadow) => `${shadow.color} ${shadow.rest}`)
        .join(", ") || "none";

const radiusOf = (raw: string, box: SpecBox) => {
  const parsed = Number.parseFloat(raw);
  const value = Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
  return value >= Math.min(box.width, box.height) / 2 || value >= FULL_RADIUS
    ? "full"
    : `${Math.round(value * 100) / 100}px`;
};

type Reader = (
  styles: CapturedStyles,
  box: SpecBox
) => readonly (readonly [string, string])[];

const side = (property: string) => (styles: CapturedStyles) => [
  [property, styles[property] ?? ""] as const,
];

const READERS: Readonly<Record<string, Reader>> = {
  backgroundColor: (styles) => [
    ["background-color", styles["background-color"] ?? ""],
  ],
  paddingInline: (styles) => [
    ["padding-left", styles["padding-left"] ?? ""],
    ["padding-right", styles["padding-right"] ?? ""],
  ],
  paddingBlock: (styles) => [
    ["padding-top", styles["padding-top"] ?? ""],
    ["padding-bottom", styles["padding-bottom"] ?? ""],
  ],
  paddingLeft: side("padding-left"),
  paddingRight: side("padding-right"),
  paddingTop: side("padding-top"),
  paddingBottom: side("padding-bottom"),
  marginLeft: side("margin-left"),
  opacity: side("opacity"),
  gap: (styles) => [
    [
      "gap",
      (styles["flex-direction"] ?? "").startsWith("column")
        ? (styles["row-gap"] ?? "")
        : (styles["column-gap"] ?? ""),
    ],
  ],
  borderRadius: (styles, box) => [
    ["border-radius", radiusOf(styles["border-top-left-radius"] ?? "0", box)],
  ],
  boxShadow: (styles) => [["box-shadow", shadowOf(styles["box-shadow"] ?? "")]],
  ...Object.fromEntries(
    ["Top", "Right", "Bottom", "Left"].flatMap((edge) =>
      ["Width", "Style", "Color"].map((part) => [
        `border${edge}${part}`,
        side(`border-${edge.toLowerCase()}-${part.toLowerCase()}`),
      ])
    )
  ),
  ...Object.fromEntries(
    ["Width", "Style", "Color"].map((part) => [
      `border${part}`,
      (styles: CapturedStyles) =>
        ["top", "right", "bottom", "left"].map(
          (edge) =>
            [
              `border-${edge}-${part.toLowerCase()}`,
              styles[`border-${edge}-${part.toLowerCase()}`] ?? "",
            ] as const
        ),
    ])
  ),
};

const normalize = (property: string, value: string, box: SpecBox) => {
  if (property.endsWith("color")) {
    return normalizeColor(value);
  }
  if (property === "box-shadow") {
    return shadowOf(value);
  }
  if (property === "border-radius") {
    return radiusOf(value, box);
  }
  if (property === "opacity") {
    return String(Math.round(Number.parseFloat(value) * 100) / 100);
  }
  return value;
};

const UNIFORM_BORDER: ReadonlySet<string> = new Set([
  "borderWidth",
  "borderStyle",
  "borderColor",
]);

/* Chrome floors a 1.5px border to 1px; an inset ring of the same width and colour paints the same pixels. */
const ringOf = (
  styles: Readonly<Record<string, string>>,
  tokens: Record<string, string>
) => {
  const width = styles.borderWidth;
  const color = styles.borderColor;
  return width === undefined || color === undefined
    ? null
    : `${normalizeColor(resolveTokens(String(color), tokens))} 0px 0px 0px ${width} inset`;
};

const within = (expected: SpecBox, actual: SpecBox) =>
  Math.abs(expected.x - actual.x) <= BOX_TOLERANCE &&
  Math.abs(expected.y - actual.y) <= BOX_TOLERANCE &&
  Math.abs(expected.width - actual.width) <= BOX_TOLERANCE &&
  Math.abs(expected.height - actual.height) <= BOX_TOLERANCE;

export interface ElementsReport {
  readonly boxes: number;
  readonly boxMismatches: readonly Mismatch[];
  readonly extra: readonly string[];
  readonly styleChecks: number;
  readonly styleMismatches: readonly Mismatch[];
}

const compareStyles = (
  element: BoardElement,
  actual: SheetElement,
  tokens: Record<string, string>
) => {
  const ring = ringOf(element.styles, tokens);
  const ringShown =
    ring !== null && shadowOf(actual.styles["box-shadow"] ?? "").includes(ring);
  const misses: Mismatch[] = [];
  let checks = 0;
  for (const [property, raw] of Object.entries(element.styles)) {
    const reader = READERS[property];
    if (ringShown && UNIFORM_BORDER.has(property)) {
      checks += 1;
    } else if (reader !== undefined) {
      for (const [css, value] of reader(actual.styles, actual.box)) {
        checks += 1;
        const expected = normalize(
          css,
          resolveTokens(String(raw), tokens),
          element.box
        );
        const got = normalize(css, value, actual.box);
        if (expected !== got) {
          misses.push({
            key: element.key,
            index: element.index,
            property: css,
            expected,
            actual: got,
          });
        }
      }
    }
  }
  return { checks, misses };
};

const fmt = (box: SpecBox | undefined) =>
  box === undefined
    ? "missing"
    : `${box.x},${box.y} ${box.width}×${box.height}`;

export const compareSheet = (
  spec: BoardSpec,
  captured: readonly SheetElement[],
  tokens: Record<string, string>
): ElementsReport => {
  const counts = new Map<string, number>();
  const byKey = new Map<string, SheetElement>();
  for (const element of captured) {
    const index = counts.get(element.key) ?? 0;
    counts.set(element.key, index + 1);
    byKey.set(`${element.key}#${index}`, element);
  }
  const boxMismatches: Mismatch[] = [];
  const styleMismatches: Mismatch[] = [];
  const seen = new Set<string>();
  let styleChecks = 0;
  for (const element of spec.elements) {
    const id = `${element.key}#${element.index}`;
    seen.add(id);
    const actual = byKey.get(id);
    if (actual === undefined || !within(element.box, actual.box)) {
      boxMismatches.push({
        key: element.key,
        index: element.index,
        property: "box",
        expected: fmt(element.box),
        actual: fmt(actual?.box),
      });
    }
    if (actual === undefined) {
      continue;
    }
    const styles = compareStyles(element, actual, tokens);
    styleChecks += styles.checks;
    styleMismatches.push(...styles.misses);
  }
  return {
    boxes: spec.elements.length,
    boxMismatches,
    extra: [...byKey.keys()].filter((id) => !seen.has(id)),
    styleChecks,
    styleMismatches,
  };
};
