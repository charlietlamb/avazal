const ABSOLUTE = /^\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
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

const isAbsolute = (name: string, value: string) =>
  name === "srcset"
    ? value
        .split(SRCSET_ENTRY)
        .filter((entry) => entry.trim() !== "")
        .every((entry) => ABSOLUTE.test(entry))
    : ABSOLUTE.test(value);

export const dropRelativeUrls = (root: Element) => {
  for (const element of root.querySelectorAll(SELECTOR)) {
    for (const name of URL_ATTRIBUTES) {
      const value = element.getAttribute(name);
      if (value !== null && !isAbsolute(name, value)) {
        element.removeAttribute(name);
      }
    }
  }
};
