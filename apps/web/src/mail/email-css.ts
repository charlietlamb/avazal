const IMPORT = /@import[^;]+;?/gi;
const SCRIPTED =
  /[\w-]+\s*:[^;{}]*?(?:expression\s*\(|(?:java|vb)script\s*:)[^;{}]*;?/gi;
const BINDING = /(?:behavior|-moz-binding)\s*:[^;{}]*;?/gi;
const FIXED = /position\s*:\s*fixed/gi;

const cleanCss = (css: string) =>
  css
    .replace(IMPORT, "")
    .replace(SCRIPTED, "")
    .replace(BINDING, "")
    .replace(FIXED, "position:static");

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
