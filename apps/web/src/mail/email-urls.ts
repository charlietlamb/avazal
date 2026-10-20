const ALLOWED = /^\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const SIGNED_IMAGE = /^\/v1\/mail\/image\/[\w-]+\?u=[\w-]+$/;
const IMAGE_ATTRIBUTES = new Set(["src", "background"]);
const URL_ATTRIBUTES = [
  "href",
  "src",
  "srcset",
  "background",
  "poster",
  "action",
  "cite",
  "xlink:href",
];
const SELECTOR = URL_ATTRIBUTES.map(
  (name) => `[${name.replace(":", "\\:")}]`
).join(",");
const SRCSET_ENTRY = /\s*,\s*/;

const isSignedImage = (name: string, value: string) =>
  IMAGE_ATTRIBUTES.has(name) && SIGNED_IMAGE.test(value);

const isAllowed = (name: string, value: string) => {
  if (isSignedImage(name, value)) {
    return true;
  }
  return name === "srcset"
    ? value
        .split(SRCSET_ENTRY)
        .filter((entry) => entry.trim() !== "")
        .every((entry) => ALLOWED.test(entry))
    : ALLOWED.test(value);
};
export const dropRelativeUrls = (root: Element) => {
  for (const element of root.querySelectorAll(SELECTOR)) {
    for (const name of URL_ATTRIBUTES) {
      const value = element.getAttribute(name);
      if (value !== null && !isAllowed(name, value)) {
        element.removeAttribute(name);
      }
    }
  }
};
