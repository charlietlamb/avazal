import DOMPurify from "dompurify";
import {
  type EmailSurface,
  isTrackingImage,
  surfaceOf,
} from "@/mail/email-surface";

export interface EmailView {
  readonly showImages: boolean;
  readonly showQuoted: boolean;
}

export interface EmailTheme {
  readonly fontUrl: string;
  readonly ink: string;
  readonly link: string;
  readonly muted: string;
}

export type { EmailSurface } from "@/mail/email-surface";

export interface EmailDocument {
  readonly blockedImages: number;
  readonly hasQuoted: boolean;
  readonly srcDoc: string;
  readonly surface: EmailSurface;
  readonly version: string;
}

const FORBID_TAGS = [
  "base",
  "button",
  "embed",
  "form",
  "frame",
  "frameset",
  "iframe",
  "input",
  "link",
  "meta",
  "object",
  "select",
  "textarea",
];
const QUOTE_SELECTOR = [
  ".gmail_quote",
  "blockquote[type='cite']",
  "#divRplyFwdMsg",
  "#appendonsend",
  ".yahoo_quoted",
  "#mail-editor-reference-message-container",
  "div[style*='border-top:solid #E1E1E1']",
  "div[style*='border-top: solid #E1E1E1']",
  "div[style*='border-top:solid #B5C4DF']",
].join(",");
const FORWARD_MARKER = /^\s*-{2,}\s*Forwarded message/i;
const REMOTE = /^\s*(?:https?:)?\/\//i;
const REMOTE_URL = /url\(\s*(['"]?)\s*(?:https?:)?\/\/[^)]*\)/gi;
const CSS_IMPORT = /@import[^;]+;?/gi;
const STYLE_BLOCK = /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi;
const COMMENT_FENCE = /<!--|-->/g;

const isForward = (element: Element) =>
  element.classList.contains("gmail_quote") &&
  FORWARD_MARKER.test(
    element.querySelector(".gmail_attr")?.textContent ?? element.textContent
  );

const quoteStart = (root: Element) =>
  [...root.querySelectorAll(QUOTE_SELECTOR)].find(
    (element) => !isForward(element)
  );

const isTrailingBlank = (node: ChildNode | null) =>
  node !== null &&
  (node.nodeName === "BR" ||
    (node.nodeType === Node.TEXT_NODE &&
      (node.textContent ?? "").trim() === ""));

const removeQuoted = (start: Element) => {
  const parent = start.parentNode;
  let next = start.nextSibling;
  while (next !== null) {
    const after = next.nextSibling;
    next.remove();
    next = after;
  }
  start.remove();
  while (parent !== null && isTrailingBlank(parent.lastChild)) {
    parent.lastChild?.remove();
  }
};

const stripRemoteStyles = (css: string) => {
  let blocked = 0;
  const cleaned = css.replace(REMOTE_URL, () => {
    blocked += 1;
    return "none";
  });
  return { cleaned, blocked };
};

const blockImages = (root: Element) => {
  let blocked = 0;
  for (const image of root.querySelectorAll("img")) {
    image.removeAttribute("srcset");
    const src = image.getAttribute("src") ?? "";
    if (REMOTE.test(src)) {
      image.setAttribute("data-blocked-src", src);
      image.removeAttribute("src");
      blocked += 1;
    }
  }
  for (const element of root.querySelectorAll("[background]")) {
    if (REMOTE.test(element.getAttribute("background") ?? "")) {
      element.removeAttribute("background");
      blocked += 1;
    }
  }
  for (const element of root.querySelectorAll("[style]")) {
    const { cleaned, blocked: count } = stripRemoteStyles(
      element.getAttribute("style") ?? ""
    );
    element.setAttribute("style", cleaned);
    blocked += count;
  }
  for (const style of root.querySelectorAll("style")) {
    const { cleaned, blocked: count } = stripRemoteStyles(
      style.textContent ?? ""
    );
    style.textContent = cleaned;
    blocked += count;
  }
  return blocked;
};

const removeTrackingImages = (root: Element) => {
  for (const image of root.querySelectorAll("img")) {
    if (isTrackingImage(image)) {
      image.remove();
    }
  }
};

const openLinksOutside = (root: Element) => {
  for (const link of root.querySelectorAll("a[href]")) {
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
  }
};

const dropImports = (root: Element) => {
  for (const style of root.querySelectorAll("style")) {
    style.textContent = (style.textContent ?? "").replace(CSS_IMPORT, "");
  }
};

const unfenceStyles = (html: string) =>
  html.replace(
    STYLE_BLOCK,
    (_, open: string, css: string, close: string) =>
      `${open}${css.replace(COMMENT_FENCE, "")}${close}`
  );

const BASE_CSS = `html,body{margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;overflow-wrap:anywhere;-webkit-text-size-adjust:100%;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
img{max-width:100%}
img[data-blocked-src]{color:transparent;background:#eef0f3}
pre{white-space:pre-wrap}`;

const appCss = (
  theme: EmailTheme
) => `@font-face{font-family:"Geist Variable";font-style:normal;font-display:swap;font-weight:100 900;src:url(${JSON.stringify(theme.fontUrl)}) format("woff2-variations")}
html,body{background:transparent!important}
body{font-family:"Geist Variable",ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:22px;color:${theme.ink}}
body *{color:inherit!important;background-color:transparent!important;font-family:inherit!important}
body :where(div,p,span,font,a,b,strong,i,em,u,s,small,big,li,ul,ol,dl,dt,dd,td,th,blockquote,center,address,cite,code,pre){font-size:inherit!important;line-height:inherit!important}
body a{color:${theme.link}!important;text-decoration:underline;text-underline-offset:2px}
blockquote{margin:0;padding-left:14px;border-left:2px solid ${theme.muted}}`;

const surfaceCss = (surface: EmailSurface, theme: EmailTheme) => {
  if (surface === "app") {
    return appCss(theme);
  }
  return surface === "paper"
    ? ":root{color-scheme:light}"
    : ":root{color-scheme:dark}";
};

export const emailDocument = (
  html: string,
  view: EmailView,
  theme: EmailTheme,
  dark: boolean
): EmailDocument => {
  const sanitized = DOMPurify.sanitize(unfenceStyles(html), {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    FORBID_TAGS,
    ADD_TAGS: ["style"],
    ADD_ATTR: ["target"],
  });
  const root =
    sanitized instanceof Element
      ? sanitized
      : document.implementation.createHTMLDocument().documentElement;
  dropImports(root);
  openLinksOutside(root);
  removeTrackingImages(root);
  const start = quoteStart(root);
  if (start !== undefined && !view.showQuoted) {
    removeQuoted(start);
  }
  const surface = surfaceOf(root, dark);
  const blockedImages = view.showImages ? 0 : blockImages(root);
  const head =
    root.querySelector("head") ??
    root.insertBefore(
      root.ownerDocument.createElement("head"),
      root.firstChild
    );
  const style = root.ownerDocument.createElement("style");
  style.textContent = `${BASE_CSS}\n${surfaceCss(surface, theme)}`;
  head.prepend(style);
  const srcDoc = `<!doctype html>${root.outerHTML}`;
  return {
    srcDoc,
    version: `${view.showImages ? "images" : "blocked"}:${view.showQuoted ? "quoted" : "folded"}:${surface}`,
    blockedImages,
    hasQuoted: start !== undefined,
    surface,
  };
};
