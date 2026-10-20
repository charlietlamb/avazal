const IMPORT = /@import[^;]+;?/gi;
const SCRIPTED =
  /[\w-]+\s*:[^;{}]*?(?:expression\s*\(|(?:java|vb)script\s*:)[^;{}]*;?/gi;
const BINDING = /(?:behavior|-moz-binding)\s*:[^;{}]*;?/gi;
const FIXED = /position\s*:\s*fixed/gi;
const VIEWPORT_SIZED =
  /[\w-]+\s*:[^;{}]*?\d\s*[dsl]?(?:vh|vw|vmin|vmax)\b[^;{}]*;?/gi;
const RELATIVE_URL =
  /url\(\s*(['"]?)(?![a-z][a-z0-9+.-]*:|\/\/|\/v1\/mail\/image\/[\w-]+\?u=[\w-]+\1\))[^)]*\)/gi;

const cleanCss = (css: string) =>
  css
    .replace(IMPORT, "")
    .replace(SCRIPTED, "")
    .replace(BINDING, "")
    .replace(FIXED, "position:static")
    .replace(VIEWPORT_SIZED, "")
    .replace(RELATIVE_URL, "none");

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
