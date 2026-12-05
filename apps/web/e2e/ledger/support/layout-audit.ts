import type { Page } from "@playwright/test";

const INTERACTIVE =
  'a[href], button, input, textarea, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="switch"], [role="checkbox"], [tabindex]:not([tabindex="-1"])';
const FOCUS_STEPS = 60;

const scanLayout = (interactiveSelector: string) => {
  interface Box {
    bottom: number;
    left: number;
    right: number;
    top: number;
  }
  const issues: string[] = [];
  const label = (node: Node) => {
    const element = node instanceof Element ? node : node.parentElement;
    const text = (node.textContent ?? "").trim().replaceAll(/\s+/g, " ");
    return `${element?.tagName.toLowerCase() ?? "?"} "${text.slice(0, 48)}"`;
  };
  const intersect = (a: Box, b: Box): Box => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  });
  const area = (box: Box) =>
    Math.max(0, box.right - box.left - 1) *
    Math.max(0, box.bottom - box.top - 1);
  const clipOf = (from: Element | null): Box => {
    let box: Box = {
      left: 0,
      top: 0,
      right: innerWidth,
      bottom: innerHeight,
    };
    for (let node = from; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX !== "visible" || style.overflowY !== "visible") {
        box = intersect(box, node.getBoundingClientRect());
      }
    }
    return box;
  };
  const visible = (element: Element) =>
    element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
    });
  const unrelated = (a: Node, b: Node) => !(a.contains(b) || b.contains(a));

  const root = document.scrollingElement ?? document.documentElement;
  if (root.scrollWidth > innerWidth + 1) {
    issues.push(`page overflows: ${root.scrollWidth}px in ${innerWidth}px`);
  }

  const controls = [...document.querySelectorAll(interactiveSelector)]
    .filter(visible)
    .map((element) => ({
      element,
      box: intersect(
        element.getBoundingClientRect(),
        clipOf(element.parentElement)
      ),
    }))
    .filter(({ box }) => area(box) > 0);
  for (const [index, a] of controls.entries()) {
    for (const b of controls.slice(index + 1)) {
      if (
        unrelated(a.element, b.element) &&
        area(intersect(a.box, b.box)) > 0
      ) {
        issues.push(
          `controls overlap: ${label(a.element)} / ${label(b.element)}`
        );
      }
    }
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const texts: { node: Text; boxes: Box[] }[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!(parent && node.textContent?.trim() && visible(parent))) {
      continue;
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    const clip = clipOf(parent);
    const boxes = [...range.getClientRects()]
      .map((rect) => intersect(rect, clip))
      .filter((box) => area(box) > 0);
    if (boxes.length === 0) {
      continue;
    }
    texts.push({ node: node as Text, boxes });
    const own = parent.getBoundingClientRect();
    const spills = boxes.some(
      (box) => box.left < own.left - 1 || box.right > own.right + 1
    );
    if (spills && getComputedStyle(parent).display !== "inline") {
      issues.push(`text spills out of its box: ${label(node)}`);
    }
    const style = getComputedStyle(parent);
    const truncated =
      (style.textOverflow === "ellipsis" || style.webkitLineClamp !== "none") &&
      (parent.scrollWidth > parent.clientWidth + 1 ||
        parent.scrollHeight > parent.clientHeight + 1);
    if (truncated && !parent.closest("[title]")) {
      issues.push(`truncated without a title: ${label(node)}`);
    }
  }
  for (const [index, a] of texts.entries()) {
    for (const b of texts.slice(index + 1)) {
      const hit = a.boxes.some((boxA) =>
        b.boxes.some((boxB) => area(intersect(boxA, boxB)) > 1)
      );
      if (hit && a.node.parentElement !== b.node.parentElement) {
        issues.push(`text overlaps: ${label(a.node)} / ${label(b.node)}`);
      }
    }
  }
  return [...new Set(issues)];
};

const scanFocus = () => {
  const element = document.activeElement;
  if (!element || element === document.body) {
    return { done: true, issue: undefined };
  }
  const PROPS = [
    "outline-style",
    "outline-width",
    "outline-color",
    "box-shadow",
    "background-color",
    "border-color",
    "color",
    "text-decoration-line",
  ];
  const snapshot = () =>
    [element, element.parentElement]
      .flatMap((node) =>
        node
          ? [null, "::before", "::after"].map((pseudo) =>
              PROPS.map((prop) =>
                getComputedStyle(node, pseudo).getPropertyValue(prop)
              ).join("|")
            )
          : []
      )
      .join(";");
  const text = (element.textContent ?? element.getAttribute("aria-label") ?? "")
    .trim()
    .slice(0, 40);
  const name = `${element.tagName.toLowerCase()} "${text}"`;
  if (!element.matches(":focus-visible")) {
    return { done: false, issue: undefined };
  }
  const focused = snapshot();
  (element as HTMLElement).blur();
  const blurred = snapshot();
  if (focused === blurred) {
    return { done: false, issue: `focus is invisible: ${name}` };
  }
  const rect = element.getBoundingClientRect();
  for (let node = element.parentElement; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.overflowX === "visible" && style.overflowY === "visible") {
      continue;
    }
    const clip = node.getBoundingClientRect();
    if (
      rect.left < clip.left - 1 ||
      rect.right > clip.right + 1 ||
      rect.top < clip.top - 1 ||
      rect.bottom > clip.bottom + 1
    ) {
      return { done: false, issue: `focused control is clipped: ${name}` };
    }
  }
  return { done: false, issue: undefined };
};

export const auditLayout = (page: Page) =>
  page.evaluate(scanLayout, INTERACTIVE);

export const auditFocus = async (page: Page) => {
  const issues = new Set<string>();
  await page.mouse.move(0, 0);
  await page.locator("body").focus();
  for (let step = 0; step < FOCUS_STEPS; step++) {
    await page.keyboard.press("Tab");
    const { done, issue } = await page.evaluate(scanFocus);
    if (issue) {
      issues.add(issue);
    }
    if (done && step > 0) {
      break;
    }
  }
  return [...issues];
};
