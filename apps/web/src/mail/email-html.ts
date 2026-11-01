import DOMPurify from "dompurify";
import { cleanStyles } from "@/mail/email-css";
import { flushEdgeMargins, trimBlankEdges } from "@/mail/email-edges";
import { foldQuotes } from "@/mail/email-quotes";
import {
  type EmailSurface,
  isTrackingImage,
  surfaceOf,
} from "@/mail/email-surface";
import { dropUnsafeUrls } from "@/mail/email-urls";

export interface EmailView {
  readonly original: boolean;
  readonly showQuoted: boolean;
}

export interface EmailTheme {
  readonly fontFamily: string;
  readonly ink: string;
  readonly link: string;
  readonly muted: string;
  readonly quiet: string;
}

export type { EmailSurface } from "@/mail/email-surface";

export interface EmailDocument {
  readonly adapted: boolean;
  readonly hasQuoted: boolean;
  readonly srcDoc: string;
  readonly surface: EmailSurface;
  readonly version: string;
}

const FORBID_TAGS = [
  "audio",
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
  "source",
  "svg",
  "textarea",
  "track",
  "video",
];
const FORBID_CONTENTS = ["button", "option", "select", "textarea"];
const STYLE_BLOCK = /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi;
const COMMENT_FENCE = /<!--|-->/g;

const framePolicy = (origin: string) => {
  const self = origin === "null" ? "'self'" : `'self' ${origin}`;
  return [
    "default-src 'none'",
    `img-src ${self} data:`,
    `font-src ${self} data:`,
    "style-src 'unsafe-inline'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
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
img{max-width:100%;overflow-wrap:normal;word-break:normal}
[data-missing-image]{display:inline-block;box-sizing:border-box;max-width:100%;vertical-align:middle}
body [data-missing-image=inline]{height:24px;line-height:24px!important;padding:0 8px!important}
body :is([data-missing-image=filled],[data-missing-image=inline]){padding:0 16px;border-radius:6px;background-color:color-mix(in srgb,currentColor 6%,transparent)!important;color:color-mix(in srgb,currentColor 45%,transparent)!important;font-size:12px!important;font-weight:400!important;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:none!important}
pre{white-space:pre-wrap}`;

const appCss = (
  theme: EmailTheme
) => `html,body{background:transparent!important}
body{font-family:${theme.fontFamily};font-size:14px;line-height:22px;color:${theme.ink}}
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
  removeTrackingImages(root);
  const hasQuoted = foldQuotes(root, view.showQuoted);
  const fitted = surfaceOf(root, dark);
  const surface = view.original ? "paper" : fitted;
  if (surface === "app") {
    trimBlankEdges(root);
    flushEdgeMargins(root);
  }
  for (const meta of root.querySelectorAll("meta")) {
    meta.remove();
  }
  dropUnsafeUrls(root);
  openLinksOutside(root);
  const head =
    root.querySelector("head") ??
    root.insertBefore(
      root.ownerDocument.createElement("head"),
      root.firstChild
    );
  const style = root.ownerDocument.createElement("style");
  style.textContent = `${BASE_CSS}\n${surfaceCss(surface, theme)}`;
  const policy = root.ownerDocument.createElement("meta");
  policy.setAttribute("http-equiv", "Content-Security-Policy");
  policy.setAttribute("content", framePolicy(window.location.origin));
  head.prepend(policy, style);
  root.setAttribute("data-surface", surface);
  const srcDoc = `<!doctype html>${root.outerHTML}`;
  return {
    srcDoc,
    version: `${view.showQuoted ? "quoted" : "folded"}:${surface}`,
    adapted: fitted !== "paper",
    hasQuoted,
    surface,
  };
};
