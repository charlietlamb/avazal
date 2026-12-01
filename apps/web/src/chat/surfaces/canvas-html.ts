import DOMPurify from "dompurify";

const FORBID_TAGS = [
  "audio",
  "base",
  "button",
  "embed",
  "form",
  "iframe",
  "img",
  "link",
  "math",
  "meta",
  "object",
  "picture",
  "script",
  "select",
  "source",
  "style",
  "svg",
  "textarea",
  "video",
];

const CHECKLIST = 'ul.checklist, ul[data-section-style="7"]';
const SVG = "http://www.w3.org/2000/svg";
const TICK = "m3.5 8.5 3 3 6-7";

let purifier: typeof DOMPurify | undefined;

const purify = () => {
  purifier ??= DOMPurify(window);
  return purifier;
};

const sameText = (left: string | null | undefined, right: string) =>
  (left ?? "").trim().toLowerCase() === right.trim().toLowerCase();

const dropLeadingTitle = (root: DocumentFragment, title: string) => {
  const first = root.firstElementChild;
  if (first?.tagName === "H1" && sameText(first.textContent, title)) {
    first.remove();
  }
};

const isChecked = (item: Element) =>
  item.classList.contains("checked") ||
  item.querySelector('input[type="checkbox"][checked]') !== null;

const checkbox = (document: Document, done: boolean) => {
  const box = document.createElement("span");
  box.setAttribute("data-checkbox", "");
  box.setAttribute("aria-hidden", "true");
  if (done) {
    const tick = document.createElementNS(SVG, "svg");
    tick.setAttribute("viewBox", "0 0 16 16");
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", TICK);
    tick.append(path);
    box.append(tick);
  }
  return box;
};

const markChecklists = (root: DocumentFragment) => {
  for (const input of root.querySelectorAll("input")) {
    if (input.closest("li") === null || input.type !== "checkbox") {
      input.remove();
    }
  }
  for (const item of root.querySelectorAll("li")) {
    const inChecklist =
      item.closest(CHECKLIST) !== null ||
      item.querySelector('input[type="checkbox"]') !== null;
    if (!inChecklist) {
      continue;
    }
    const done = isChecked(item);
    item.setAttribute("data-check", done ? "done" : "open");
    for (const input of item.querySelectorAll("input")) {
      input.remove();
    }
    item.prepend(checkbox(root.ownerDocument, done));
  }
};

const openLinksOutside = (root: DocumentFragment) => {
  for (const link of root.querySelectorAll("a[href]")) {
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noreferrer noopener");
  }
};

export type ImageSource = (src: string) => string | null;

/* Only images the caller can serve itself stay, pointed at that source. */
const routeImages = (root: DocumentFragment, imageSource: ImageSource) => {
  for (const image of root.querySelectorAll("img")) {
    const src = imageSource(image.getAttribute("src") ?? "");
    if (src === null) {
      image.remove();
      continue;
    }
    image.setAttribute("src", src);
    image.setAttribute("loading", "lazy");
    image.setAttribute("decoding", "async");
    image.setAttribute("referrerpolicy", "no-referrer");
  }
};

export const canvasFragment = (
  html: string,
  title: string,
  imageSource: ImageSource | null = null
): DocumentFragment | null => {
  if (typeof window === "undefined") {
    return null;
  }
  const fragment = purify().sanitize(html, {
    FORBID_TAGS:
      imageSource === null
        ? FORBID_TAGS
        : FORBID_TAGS.filter((tag) => tag !== "img"),
    FORBID_ATTR: ["style", "id", "srcset"],
    RETURN_DOM_FRAGMENT: true,
  });
  if (imageSource !== null) {
    routeImages(fragment, imageSource);
  }
  dropLeadingTitle(fragment, title);
  markChecklists(fragment);
  openLinksOutside(fragment);
  return fragment;
};
