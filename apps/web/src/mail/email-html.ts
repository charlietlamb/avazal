import DOMPurify from "dompurify";
import { cleanStyles } from "@/mail/email-css";
import { flushEdgeMargins, trimBlankEdges } from "@/mail/email-edges";
import { foldQuotes } from "@/mail/email-quotes";
import {
  type EmailSurface,
  isTrackingImage,
  surfaceOf,
} from "@/mail/email-surface";
import { dropRelativeUrls } from "@/mail/email-urls";

export interface EmailView {
  readonly showImages: boolean;
  readonly showQuoted: boolean;
}

export interface EmailTheme {
  readonly fontUrl: string;
  readonly ink: string;
  readonly link: string;
  readonly muted: string;
  readonly quiet: string;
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
  "math",
  "object",
  "select",
  "svg",
  "textarea",
];
const FORBID_CONTENTS = ["button", "option", "select", "textarea"];
const REMOTE = /^\s*(?:https?:)?\/\//i;
const REMOTE_URL = /url\(\s*(['"]?)\s*(?:https?:)?\/\/[^)]*\)/gi;
const STYLE_BLOCK = /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi;
const COMMENT_FENCE = /<!--|-->/g;
const PROXIED_URL = /url\(\s*(['"]?)\s*((?:https?:)?\/\/[^)'"\s]+)\s*\1\s*\)/gi;

const proxied = (url: string) => {
  const trimmed = url.trim();
  const absolute = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  return `/v1/mail/image?url=${encodeURIComponent(absolute)}`;
};

const proxyStyles = (css: string) =>
  stripRemoteStyles(
    css.replace(PROXIED_URL, (_, __, url: string) => `url("${proxied(url)}")`)
  ).cleaned;

const proxyImages = (root: Element) => {
  for (const image of root.querySelectorAll("img")) {
    image.removeAttribute("srcset");
    const src = image.getAttribute("src") ?? "";
    if (REMOTE.test(src)) {
      image.setAttribute("src", proxied(src));
    }
  }
  for (const element of root.querySelectorAll("[background]")) {
    const background = element.getAttribute("background") ?? "";
    if (REMOTE.test(background)) {
      element.setAttribute("background", proxied(background));
    }
  }
  for (const element of root.querySelectorAll("[style]")) {
    element.setAttribute(
      "style",
      proxyStyles(element.getAttribute("style") ?? "")
    );
  }
  for (const style of root.querySelectorAll("style")) {
    style.textContent = proxyStyles(style.textContent ?? "");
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

const unfenceStyles = (html: string) =>
  html.replace(
    STYLE_BLOCK,
    (_, open: string, css: string, close: string) =>
      `${open}${css.replace(COMMENT_FENCE, "")}${close}`
  );

const BASE_CSS = `html,body{margin:0;padding:0}
html{overflow-y:hidden}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;overflow-wrap:anywhere;-webkit-text-size-adjust:100%;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
img{max-width:100%}
img[data-blocked-src]{color:transparent;background:#eef0f3}
pre{white-space:pre-wrap}`;

const appCss = (
  theme: EmailTheme
) => `@font-face{font-family:"Geist Variable";font-style:normal;font-display:swap;font-weight:100 900;src:url(${JSON.stringify(theme.fontUrl)}) format("woff2-variations")}
html,body{background:transparent!important}
body{font-family:"Geist Variable",ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:22px;color:${theme.ink}}
body *{color:inherit!important;background-color:transparent!important;font-family:inherit!important;border-color:${theme.muted}!important}
body :where(div,p,span,font,a,b,strong,i,em,u,s,small,big,li,ul,ol,dl,dt,dd,td,th,blockquote,center,address,cite,code,pre){font-size:inherit!important;line-height:inherit!important}
body a[href],body a[href] *{color:${theme.link}!important;text-decoration:underline;text-underline-offset:2px}
body :is(pre,code,kbd,samp,tt),body :is(pre,code,kbd,samp,tt) *{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace!important;font-size:13px!important}
body,body :where(p,div,li,dd,dt,td,th,blockquote,h1,h2,h3,h4,h5,h6,pre){unicode-bidi:plaintext}
body :is(.gmail_signature,.gmail_signature_prefix,.moz-signature,[id=Signature],blockquote,.yahoo_quoted,.moz-cite-prefix),body :is(.gmail_signature,.gmail_signature_prefix,.moz-signature,[id=Signature],blockquote,.yahoo_quoted,.moz-cite-prefix) *{color:${theme.quiet}!important}
body hr{height:0!important;border:0!important;border-top:1px solid ${theme.muted}!important}
body :is(blockquote,.yahoo_quoted){margin:0!important;padding:0 0 0 14px!important;border:0!important;border-left:2px solid ${theme.muted}!important}`;

const surfaceCss = (surface: EmailSurface, theme: EmailTheme) => {
  if (surface === "app") {
    return appCss(theme);
  }
  return surface === "paper"
    ? ":root{color-scheme:light}"
    : ":root{color-scheme:dark}";
};

let purifier: typeof DOMPurify | undefined;

const purify = () => {
  purifier ??= DOMPurify(window);
  return purifier;
};

export const emailDocument = (
  html: string,
  view: EmailView,
  theme: EmailTheme,
  dark: boolean
): EmailDocument => {
  const sanitized = purify().sanitize(unfenceStyles(html), {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    FORBID_TAGS,
    ADD_FORBID_CONTENTS: FORBID_CONTENTS,
    ADD_TAGS: ["style", "meta"],
    ADD_ATTR: ["target", "content"],
  });
  const root =
    sanitized instanceof Element
      ? sanitized
      : document.implementation.createHTMLDocument().documentElement;
  cleanStyles(root);
  dropRelativeUrls(root);
  openLinksOutside(root);
  removeTrackingImages(root);
  const hasQuoted = foldQuotes(root, view.showQuoted);
  const surface = surfaceOf(root, dark);
  if (surface === "app") {
    trimBlankEdges(root);
    flushEdgeMargins(root);
  }
  for (const meta of root.querySelectorAll("meta")) {
    meta.remove();
  }
  const blockedImages = view.showImages ? 0 : blockImages(root);
  if (view.showImages) {
    proxyImages(root);
  }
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
    hasQuoted,
    surface,
  };
};
