import { dimension } from "@/mail/email-surface";

const FILLED_MIN_PX = 48;
const UNKNOWN_HEIGHT_MAX_PX = 120;

const failed = (image: HTMLImageElement) =>
  image.complete && image.naturalWidth === 0;

const pin = (element: HTMLElement, property: string, px: number) =>
  element.style.setProperty(property, `${px}px`, "important");

const replaceMissingImage = (image: HTMLImageElement) => {
  const width = dimension(image, "width");
  const height = dimension(image, "height");
  const boxWidth = width ?? height;
  const boxHeight = height ?? Math.min(width ?? 0, UNKNOWN_HEIGHT_MAX_PX);
  if (boxWidth === undefined) {
    image.remove();
    return;
  }
  const filled = boxWidth >= FILLED_MIN_PX && boxHeight >= FILLED_MIN_PX;
  const alt = image.alt.trim();
  const placeholder = image.ownerDocument.createElement("span");
  placeholder.setAttribute("data-missing-image", filled ? "filled" : "blank");
  pin(placeholder, "width", boxWidth);
  pin(placeholder, "height", boxHeight);
  if (filled && alt !== "") {
    pin(placeholder, "line-height", boxHeight);
    placeholder.textContent = alt;
    placeholder.title = alt;
  }
  image.replaceWith(placeholder);
};

export const replaceMissingImages = (document: Document) => {
  for (const image of [...document.images]) {
    if (failed(image)) {
      replaceMissingImage(image);
    }
  }
};

export const watchMissingImages = (document: Document) => {
  const onError = (event: Event) => {
    const target = event.target as Element | null;
    if (target?.tagName === "IMG") {
      replaceMissingImage(target as HTMLImageElement);
    }
  };
  document.addEventListener("error", onError, true);
  return () => document.removeEventListener("error", onError, true);
};
