const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const HTML_SPECIAL = /[&<>"']/g;

export const escapeHtml = (value: string) =>
  value.replace(HTML_SPECIAL, (char) => HTML_ESCAPES[char] ?? char);
