import type { Page } from "@playwright/test";

interface Box {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

interface AuditWindow {
  scanFocus: () => { done: boolean; issue?: string };
  scanLayout: (selector: string) => string[];
}

const INTERACTIVE =
  'a[href], button, input, textarea, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="switch"], [role="checkbox"], [tabindex]:not([tabindex="-1"])';
const FOCUS_STEPS = 60;
const FOCUS_PROPS = [
  "outline-style",
  "outline-width",
  "outline-color",
  "box-shadow",
  "background-color",
  "border-color",
  "color",
  "text-decoration-line",
];

function describeNode(node: Node) {
  const element = node instanceof Element ? node : node.parentElement;
  const text = (node.textContent ?? "").trim().replaceAll(/\s+/g, " ");
  return `${element?.tagName.toLowerCase() ?? "?"} "${text.slice(0, 48)}"`;
}

function intersect(a: Box, b: Box): Box {
  return {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  };
}

function area(box: Box) {
  return (
    Math.max(0, box.right - box.left - 1) *
    Math.max(0, box.bottom - box.top - 1)
  );
}

function clips(element: Element) {
  const style = getComputedStyle(element);
  return style.overflowX !== "visible" || style.overflowY !== "visible";
}

function clipOf(from: Element | null): Box {
  let box: Box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  for (let node = from; node; node = node.parentElement) {
    if (clips(node)) {
      box = intersect(box, node.getBoundingClientRect());
    }
  }
  return box;
}

function isShown(element: Element) {
  return element.checkVisibility({
    opacityProperty: true,
    visibilityProperty: true,
  });
}

function onTop(element: Element, box: Box) {
  const hit = document.elementFromPoint(
    (box.left + box.right) / 2,
    (box.top + box.bottom) / 2
  );
  return hit !== null && (element.contains(hit) || hit.contains(element));
}

function overflowIssues() {
  const root = document.scrollingElement ?? document.documentElement;
  return root.scrollWidth > innerWidth + 1
    ? [`page overflows: ${root.scrollWidth}px in ${innerWidth}px`]
    : [];
}

function controlIssues(selector: string) {
  const controls = [...document.querySelectorAll(selector)]
    .filter(isShown)
    .map((element) => ({
      element,
      box: intersect(
        element.getBoundingClientRect(),
        clipOf(element.parentElement)
      ),
    }))
    .filter(({ element, box }) => area(box) > 0 && onTop(element, box));
  return controls.flatMap((a, index) =>
    controls
      .slice(index + 1)
      .filter(
        (b) =>
          !(a.element.contains(b.element) || b.element.contains(a.element)) &&
          area(intersect(a.box, b.box)) > 0
      )
      .map(
        (b) =>
          `controls overlap: ${describeNode(a.element)} / ${describeNode(b.element)}`
      )
  );
}

function textBoxes(node: Text, parent: Element) {
  const range = document.createRange();
  range.selectNodeContents(node);
  const clip = clipOf(parent);
  return [...range.getClientRects()]
    .map((rect) => intersect(rect, clip))
    .filter((box) => area(box) > 0 && onTop(parent, box));
}

function isTruncated(element: HTMLElement) {
  const style = getComputedStyle(element);
  return (
    (style.textOverflow === "ellipsis" || style.webkitLineClamp !== "none") &&
    (element.scrollWidth > element.clientWidth + 1 ||
      element.scrollHeight > element.clientHeight + 1)
  );
}

function textNodeIssues(node: Text, parent: HTMLElement, boxes: Box[]) {
  const own = parent.getBoundingClientRect();
  const spills =
    getComputedStyle(parent).display !== "inline" &&
    boxes.some((box) => box.left < own.left - 1 || box.right > own.right + 1);
  return [
    ...(spills ? [`text spills out of its box: ${describeNode(node)}`] : []),
    ...(isTruncated(parent) && !parent.closest("[title]")
      ? [`truncated without a title: ${describeNode(node)}`]
      : []),
  ];
}

function boxesMeet(a: Box[], b: Box[]) {
  return a.some((boxA) => b.some((boxB) => area(intersect(boxA, boxB)) > 1));
}

function textIssues() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const texts: { node: Text; parent: HTMLElement; boxes: Box[] }[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (parent && node.textContent?.trim() && isShown(parent)) {
      const boxes = textBoxes(node as Text, parent);
      if (boxes.length > 0) {
        texts.push({ node: node as Text, parent, boxes });
      }
    }
  }
  const own = texts.flatMap(({ node, parent, boxes }) =>
    textNodeIssues(node, parent, boxes)
  );
  const overlaps = texts.flatMap((a, index) =>
    texts
      .slice(index + 1)
      .filter((b) => a.parent !== b.parent && boxesMeet(a.boxes, b.boxes))
      .map(
        (b) =>
          `text overlaps: ${describeNode(a.node)} / ${describeNode(b.node)}`
      )
  );
  return [...own, ...overlaps];
}

function scanLayout(selector: string) {
  return [
    ...new Set([
      ...overflowIssues(),
      ...controlIssues(selector),
      ...textIssues(),
    ]),
  ];
}

function focusSnapshot(element: Element) {
  return [element, element.parentElement]
    .flatMap((node) =>
      node
        ? [null, "::before", "::after"].map((pseudo) =>
            FOCUS_PROPS.map((prop) =>
              getComputedStyle(node, pseudo).getPropertyValue(prop)
            ).join("|")
          )
        : []
    )
    .join(";");
}

function clippedBy(element: Element) {
  const rect = element.getBoundingClientRect();
  for (let node = element.parentElement; node; node = node.parentElement) {
    const clip = node.getBoundingClientRect();
    const outside =
      rect.left < clip.left - 1 ||
      rect.right > clip.right + 1 ||
      rect.top < clip.top - 1 ||
      rect.bottom > clip.bottom + 1;
    const fits = rect.width <= clip.width + 1 && rect.height <= clip.height + 1;
    if (clips(node) && fits && outside) {
      return true;
    }
  }
  return false;
}

function scanFocus() {
  const element = document.activeElement;
  if (!element || element === document.body) {
    return { done: true };
  }
  if (!element.matches(":focus-visible")) {
    return { done: false };
  }
  const name = describeNode(element);
  const focused = focusSnapshot(element);
  (element as HTMLElement).blur();
  if (focused === focusSnapshot(element)) {
    return { done: false, issue: `focus is invisible: ${name}` };
  }
  return clippedBy(element)
    ? { done: false, issue: `focused control is clipped: ${name}` }
    : { done: false };
}

const AUDIT_SCRIPT = [
  describeNode,
  intersect,
  area,
  clips,
  clipOf,
  isShown,
  onTop,
  overflowIssues,
  controlIssues,
  textBoxes,
  isTruncated,
  textNodeIssues,
  boxesMeet,
  textIssues,
  scanLayout,
  focusSnapshot,
  clippedBy,
  scanFocus,
]
  .map(String)
  .join("\n");

const install = (page: Page) =>
  page.addScriptTag({
    content: `(() => {\nconst FOCUS_PROPS = ${JSON.stringify(FOCUS_PROPS)};\n${AUDIT_SCRIPT}\nObject.assign(window, { scanLayout, scanFocus });\n})();`,
  });

export const auditLayout = async (page: Page) => {
  await install(page);
  return page.evaluate(
    (selector) => (window as unknown as AuditWindow).scanLayout(selector),
    INTERACTIVE
  );
};

export const auditFocus = async (page: Page) => {
  await install(page);
  const issues = new Set<string>();
  await page.mouse.move(0, 0);
  await page.locator("body").focus();
  for (let step = 0; step < FOCUS_STEPS; step++) {
    await page.keyboard.press("Tab");
    const { done, issue } = await page.evaluate(() =>
      (window as unknown as AuditWindow).scanFocus()
    );
    if (issue) {
      issues.add(issue);
    }
    if (done && step > 0) {
      break;
    }
  }
  return [...issues];
};
