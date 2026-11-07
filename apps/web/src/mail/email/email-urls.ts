import {
  IMAGE_URL_ATTRIBUTES,
  isSignedImage,
  srcsetUrls,
} from "@avazal/schema/mail/content/email-images";

const ABSOLUTE = /^\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const INLINE = /^\s*(?:data|cid):/i;
const REMOTE = /https?:|(?:^|[\s,'"(=])[\\/]{2}/i;
const IMAGE_ATTRIBUTES: ReadonlySet<string> = new Set(IMAGE_URL_ATTRIBUTES);
const LINK_ELEMENTS = new Set(["A", "AREA"]);
const NAVIGATION_ATTRIBUTES = new Set([
  "href",
  "action",
  "cite",
  "formaction",
  "xlink:href",
]);
const TEXT_ATTRIBUTES = new Set(["alt", "title", "aria-label", "style"]);

export const loadsLocally = (url: string) =>
  INLINE.test(url) || isSignedImage(url);

const keepsImageUrl = (name: string, value: string) =>
  name === "srcset"
    ? srcsetUrls(value).every(loadsLocally)
    : loadsLocally(value);

const keepsAttribute = (element: Element, name: string, value: string) => {
  if (TEXT_ATTRIBUTES.has(name)) {
    return true;
  }
  if (IMAGE_ATTRIBUTES.has(name)) {
    return keepsImageUrl(name, value);
  }
  if (name === "href" && LINK_ELEMENTS.has(element.tagName.toUpperCase())) {
    return ABSOLUTE.test(value);
  }
  if (NAVIGATION_ATTRIBUTES.has(name)) {
    return ABSOLUTE.test(value) && !REMOTE.test(value);
  }
  return !REMOTE.test(value);
};

export const dropUnsafeUrls = (root: Element) => {
  for (const image of root.querySelectorAll("img")) {
    if (REMOTE.test(image.getAttribute("src") ?? "")) {
      image.remove();
    }
  }
  for (const element of [root, ...root.querySelectorAll("*")]) {
    for (const { name, value } of [...element.attributes]) {
      if (!keepsAttribute(element, name.toLowerCase(), value)) {
        element.removeAttribute(name);
      }
    }
  }
};
