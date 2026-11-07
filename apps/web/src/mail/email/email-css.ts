import { loadsLocally } from "@/mail/email/email-urls";

const IMPORT = /@import[^;]+;?/gi;
const SCRIPTED =
  /[\w-]+\s*:[^;{}]*?(?:expression\s*\(|(?:java|vb)script\s*:)[^;{}]*;?/gi;
const BINDING = /(?:behavior|-moz-binding)\s*:[^;{}]*;?/gi;
const FIXED = /position\s*:\s*fixed/gi;
const VIEWPORT_SIZED =
  /[\w-]+\s*:[^;{}]*?\d\s*[dsl]?(?:vh|vw|vmin|vmax)\b[^;{}]*;?/gi;
const CSS_URL = /url\(\s*(['"]?)([^)]*?)\1\s*\)/gi;
const REMOTE_STRING = /(['"])\s*(?:https?:|[\\/]{2})[^'"]*\1/gi;
const LEADING_QUOTE = /^\s*['"]/;

const keepLocalUrl = (whole: string, _quote: string, url: string) =>
  loadsLocally(url.replace(LEADING_QUOTE, "")) ? whole : "none";

const cleanCss = (css: string) =>
  css
    .replace(IMPORT, "")
    .replace(SCRIPTED, "")
    .replace(BINDING, "")
    .replace(FIXED, "position:static")
    .replace(VIEWPORT_SIZED, "")
    .replace(CSS_URL, keepLocalUrl)
    .replace(REMOTE_STRING, '""');

export const cleanStyles = (root: Element) => {
  for (const style of root.querySelectorAll("style")) {
    style.textContent = cleanCss(style.textContent ?? "");
  }
  for (const element of root.querySelectorAll("[style]")) {
    element.setAttribute(
      "style",
      cleanCss(element.getAttribute("style") ?? "")
    );
  }
};
