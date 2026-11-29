/* Paper V0: a page runs with no network and no way back to Avazal. The iframe's
   sandbox gives it an opaque origin (no cookies, storage or parent access); this
   policy shuts every request so nothing it holds can leave. */
export const ARTIFACT_PAGE_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "media-src data: blob:",
  "font-src data:",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

export const ARTIFACT_PAGE_SANDBOX = "allow-scripts";

const DOCTYPE = /^\s*<!doctype[^>]*>/i;

export const sandboxedHtml = (html: string) => {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${ARTIFACT_PAGE_POLICY}">`;
  const doctype = DOCTYPE.exec(html)?.[0];
  return doctype === undefined
    ? `${meta}${html}`
    : `${doctype}${meta}${html.slice(doctype.length)}`;
};
