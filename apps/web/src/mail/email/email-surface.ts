export type EmailSurface = "paper" | "native" | "app";

const TRACKING_MAX_PX = 4;
const FIXED_WIDTH_MIN_PX = 480;
const CONTENT_IMAGE_MIN_PX = 200;

const PX = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/i;
const HIDDEN_STYLE =
  /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?\s*(?:;|$)|max-(?:width|height)\s*:\s*0)/i;
const BACKGROUND_DECLARATION = /background(?:-color|-image)?\s*:\s*([^;}"]+)/gi;
const NEUTRAL_BACKGROUND =
  /^(?:none|transparent|inherit|initial|unset|white|#fff|#ffffff|rgba?\(\s*255\s*,\s*255\s*,\s*255\s*(?:,\s*1(?:\.0+)?\s*)?\)|rgba\([^)]*,\s*0(?:\.0+)?\s*\))(?:\s*!important)?$/i;
const DARK_SCHEME = /prefers-color-scheme\s*:\s*dark/i;
const HIGHLIGHTS = new Set([
  "SPAN",
  "FONT",
  "MARK",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
]);

const styleProperty = (element: Element, property: string) =>
  new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "i")
    .exec(element.getAttribute("style") ?? "")?.[1]
    ?.trim();

const pixels = (value: string | null | undefined) => {
  const match = PX.exec(value ?? "");
  return match === null ? undefined : Number(match[1]);
};

export const dimension = (element: Element, axis: "width" | "height") =>
  pixels(styleProperty(element, axis)) ?? pixels(element.getAttribute(axis));

export const isTrackingImage = (image: Element) => {
  if (HIDDEN_STYLE.test(image.getAttribute("style") ?? "")) {
    return true;
  }
  if (image.hasAttribute("hidden")) {
    return true;
  }
  const width = dimension(image, "width");
  const height = dimension(image, "height");
  return (
    (width !== undefined && width <= TRACKING_MAX_PX) ||
    (height !== undefined && height <= TRACKING_MAX_PX)
  );
};

const hasFixedWidth = (element: Element) =>
  ["width", "min-width", "max-width"].some(
    (property) =>
      (pixels(styleProperty(element, property)) ?? 0) >= FIXED_WIDTH_MIN_PX
  ) || (pixels(element.getAttribute("width")) ?? 0) >= FIXED_WIDTH_MIN_PX;

const isContentImage = (image: Element) =>
  !isTrackingImage(image) &&
  (dimension(image, "width") ?? 0) >= CONTENT_IMAGE_MIN_PX;

const coloursBackground = (css: string) =>
  [...css.matchAll(BACKGROUND_DECLARATION)].some(
    ([, value]) => !NEUTRAL_BACKGROUND.test((value ?? "").trim())
  );

const styleText = (root: Element) =>
  [...root.querySelectorAll("style")]
    .map((style) => style.textContent ?? "")
    .join("\n");

const isDesigned = (root: Element) => {
  const elements = [...root.querySelectorAll("*")];
  return (
    elements.some(
      (element) =>
        (element.tagName !== "IMG" && hasFixedWidth(element)) ||
        element.hasAttribute("background") ||
        !NEUTRAL_BACKGROUND.test(element.getAttribute("bgcolor") ?? "none") ||
        (!HIGHLIGHTS.has(element.tagName) &&
          coloursBackground(element.getAttribute("style") ?? ""))
    ) ||
    [...root.querySelectorAll("img")].some(isContentImage) ||
    coloursBackground(styleText(root))
  );
};

const declaresDark = (root: Element) =>
  DARK_SCHEME.test(styleText(root)) ||
  [
    ...root.querySelectorAll(
      "meta[name='color-scheme'], meta[name='supported-color-schemes']"
    ),
  ].some((meta) => (meta.getAttribute("content") ?? "").includes("dark"));

export const surfaceOf = (root: Element, dark: boolean): EmailSurface => {
  if (!isDesigned(root)) {
    return "app";
  }
  return dark && declaresDark(root) ? "native" : "paper";
};
