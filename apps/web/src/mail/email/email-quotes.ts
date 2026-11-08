import { isBlank } from "@/mail/email/email-edges";

const CONTAINERS = [
  ".gmail_quote",
  "blockquote[type='cite']",
  ".yahoo_quoted",
].join(",");
const SEPARATORS = [
  "#appendonsend",
  "#divRplyFwdMsg",
  "#mail-editor-reference-message-container",
  "div[style*='border-top:solid #E1E1E1']",
  "div[style*='border-top: solid #E1E1E1']",
  "div[style*='border-top:solid #B5C4DF']",
  "div[style*='border-top: solid #B5C4DF']",
].join(",");
const SIGNATURES =
  ".gmail_signature, .gmail_signature_prefix, .moz-signature, #Signature, [id^='Signature']";
const FORWARD_START =
  /^\s*(?:-{2,}\s*Forwarded message|Begin forwarded message:)/i;
const FORWARD_SUBJECT = /\bSubject:\s*(?:FW|Fwd?)\s*:/i;
const FORWARD_PEEK = 600;

type Quote =
  | { readonly kind: "container"; readonly element: Element }
  | { readonly kind: "separator"; readonly element: Element };

const following = (element: Element) => {
  const nodes: ChildNode[] = [];
  for (
    let current: Element | null = element;
    current !== null && current.tagName !== "BODY";
    current = current.parentElement
  ) {
    for (let next = current.nextSibling; next; next = next.nextSibling) {
      nodes.push(next);
    }
  }
  return nodes;
};

const hasContentBefore = (element: Element) => {
  const body = element.ownerDocument.body;
  const range = element.ownerDocument.createRange();
  range.setStart(body, 0);
  range.setEndBefore(element);
  return !isBlank(range.cloneContents());
};

const peekAfter = (element: Element) =>
  following(element)
    .map((node) => node.textContent ?? "")
    .join(" ")
    .slice(0, FORWARD_PEEK);

const isForward = (quote: Quote) => {
  if (quote.kind === "separator") {
    const header = `${quote.element.textContent ?? ""} ${peekAfter(quote.element)}`;
    return FORWARD_SUBJECT.test(header) || FORWARD_START.test(header);
  }
  const attribution =
    quote.element.querySelector(".gmail_attr")?.textContent ??
    quote.element.textContent ??
    "";
  return FORWARD_START.test(attribution);
};

const isSignature = (node: Node) =>
  node.nodeType === Node.ELEMENT_NODE &&
  ((node as Element).matches(SIGNATURES) ||
    (node as Element).querySelector(SIGNATURES) !== null);

const isTrailing = (quote: Quote) =>
  quote.kind === "separator" ||
  following(quote.element).every((node) => isBlank(node) || isSignature(node));

const quotesOf = (root: Element): readonly Quote[] =>
  [...root.querySelectorAll(`${CONTAINERS},${SEPARATORS}`)].map((element) =>
    element.matches(SEPARATORS)
      ? { kind: "separator", element }
      : { kind: "container", element }
  );

const foldable = (quote: Quote) =>
  !isForward(quote) && isTrailing(quote) && hasContentBefore(quote.element);

const removeQuote = (quote: Quote) => {
  const citePrefix = quote.element.previousElementSibling;
  if (citePrefix?.matches(".moz-cite-prefix")) {
    citePrefix.remove();
  }
  if (quote.kind === "separator") {
    for (const node of following(quote.element)) {
      node.remove();
    }
  }
  quote.element.remove();
};

export const foldQuotes = (root: Element, show: boolean) => {
  const quote = quotesOf(root).find(foldable);
  if (quote !== undefined && !show) {
    removeQuote(quote);
  }
  return quote !== undefined;
};
