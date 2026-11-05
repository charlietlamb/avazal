import type { Page } from "@playwright/test";
import type { SpecBox } from "../design/artboards";

export type CapturedStyles = Readonly<Record<string, string>>;

export interface SheetElement {
  readonly box: SpecBox;
  readonly key: string;
  readonly styles: CapturedStyles;
}

export interface SheetCapture {
  readonly dark: boolean;
  readonly elements: readonly SheetElement[];
  readonly panel: string;
  readonly textRects: readonly SpecBox[];
  readonly tokens: Readonly<Record<string, string>>;
}

const PROPERTIES = [
  "background-color",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-left-radius",
  "box-shadow",
  "opacity",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "column-gap",
  "row-gap",
  "flex-direction",
  "margin-left",
];

/* Runs in the page, so every helper it needs is declared inside it. */
const collect = ({
  names,
  properties,
}: {
  readonly names: readonly string[];
  readonly properties: readonly string[];
}) => {
  const frame = document.querySelector<HTMLElement>("[data-todo-sheet-frame]");
  const root = frame ?? document.body;
  const origin = root.getBoundingClientRect();
  const toBox = (rect: DOMRect) => ({
    x: Math.round((rect.x - origin.x) * 100) / 100,
    y: Math.round((rect.y - origin.y) * 100) / 100,
    width: Math.round(rect.width * 100) / 100,
    height: Math.round(rect.height * 100) / 100,
  });
  const ancestors = (element: HTMLElement) => {
    const list: HTMLElement[] = [];
    for (let at = element.parentElement; at !== null; at = at.parentElement) {
      list.push(at);
    }
    return list;
  };
  const visibleTop = (element: HTMLElement) => {
    const scrollTops = ancestors(element)
      .filter((parent) => getComputedStyle(parent).overflowY !== "visible")
      .map((parent) => parent.getBoundingClientRect().top);
    const head = element
      .closest("tbody")
      ?.closest("table")
      ?.querySelector("thead tr")
      ?.getBoundingClientRect().bottom;
    return Math.max(
      Number.NEGATIVE_INFINITY,
      ...scrollTops,
      head ?? Number.NEGATIVE_INFINITY
    );
  };
  const faded = (element: HTMLElement) =>
    [element, ...ancestors(element)].some((node) => {
      const style = getComputedStyle(node);
      return Number(style.opacity) === 0 || style.visibility === "hidden";
    });
  const shown = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom - visibleTop(element) > 0.5 &&
      !faded(element)
    );
  };
  const sameBox = (outer: DOMRect, inner: DOMRect) =>
    Math.abs(inner.width - outer.width) <= 1 &&
    Math.abs(inner.height - outer.height) <= 1;
  const chainOf = (element: HTMLElement) => {
    const outer = element.getBoundingClientRect();
    const chain: HTMLElement[] = [];
    let current = element;
    while (current.children.length === 1) {
      const child = current.children[0] as HTMLElement;
      if (!sameBox(outer, child.getBoundingClientRect())) {
        break;
      }
      chain.push(child);
      current = child;
    }
    return chain;
  };
  const empty = new Set(["", "0px", "normal", "none", "rgba(0, 0, 0, 0)"]);
  const ownOnly = (property: string) =>
    property === "opacity" ||
    (property.startsWith("border-") && !property.endsWith("radius"));
  const stylesOf = (element: HTMLElement) => {
    const chain = chainOf(element);
    const own = getComputedStyle(element);
    const styles: Record<string, string> = {};
    for (const property of properties) {
      const value = own.getPropertyValue(property);
      const deeper = chain
        .map((node) => getComputedStyle(node).getPropertyValue(property))
        .find((entry) => !empty.has(entry));
      styles[property] =
        ownOnly(property) || !empty.has(value) ? value : (deeper ?? value);
    }
    return styles;
  };
  const keyOf = (element: HTMLElement) =>
    element.dataset.design === "toast"
      ? "todo-toast"
      : (element.dataset.design ?? "");
  const elements = [
    ...document.querySelectorAll<HTMLElement>(
      '[data-design^="todo-"], [data-design="toast"]'
    ),
  ]
    .filter(shown)
    .map((element) => ({
      key: keyOf(element),
      box: toBox(element.getBoundingClientRect()),
      styles: stylesOf(element),
    }));
  const probe = document.createElement("span");
  document.body.append(probe);
  const tokens: Record<string, string> = {};
  for (const name of names) {
    probe.style.color = `var(--color-${name}, var(--${name}))`;
    tokens[name] = getComputedStyle(probe).color;
  }
  probe.remove();
  const textRects: ReturnType<typeof toBox>[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if ((node.textContent ?? "").trim().length > 0) {
      range.selectNodeContents(node);
      textRects.push(
        ...[...range.getClientRects()]
          .filter((rect) => rect.width > 0 && rect.height > 0)
          .map(toBox)
      );
    }
  }
  textRects.push(
    ...[
      ...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input, textarea"
      ),
    ]
      .filter((field) => field.value.length > 0 || field.placeholder.length > 0)
      .map((field) => toBox(field.getBoundingClientRect()))
  );
  return {
    dark: document.documentElement.classList.contains("dark"),
    elements,
    panel: frame === null ? "" : getComputedStyle(frame).backgroundColor,
    textRects,
    tokens,
  };
};

export const captureSheet = (
  page: Page,
  tokens: readonly string[]
): Promise<SheetCapture> =>
  page.evaluate(collect, { names: [...tokens], properties: PROPERTIES });
