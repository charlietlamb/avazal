import {
  type PromptRef,
  PromptRefTarget,
  refSigil,
  refText,
} from "@avazal/schema/ambient/triggers/prompt";
import {
  INLINE_REF_ICON,
  type InlineRefTone,
  inlineRefChildren,
  inlineRefClass,
} from "@avazal/ui/lib/text/inline-ref";
import { Option, Schema } from "effect";
import { plainSpaces } from "@/chat/composer/editor/chars";
import { TOKEN_ATTRIBUTE } from "@/chat/composer/editor/composer-tokens";
import { TYPED_TIME, WRITTEN_TIME } from "@/prompt/prompt-time";

export interface PromptValue {
  readonly refs: readonly PromptRef[];
  readonly text: string;
}

export const EMPTY_PROMPT: PromptValue = { refs: [], text: "" };

const REF_TOKEN = "Ref";
const TIME_TOKEN = "Time";
const SVG = "http://www.w3.org/2000/svg";
const CAPITAL = /^[A-Z]/;
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const LINE_TAGS = new Set(["DIV", "P", "LI"]);

const decodeTarget = Schema.decodeUnknownOption(PromptRefTarget);

export const refFace = (ref: PromptRefTarget) => {
  const channel = refSigil(ref) === "#";
  const tone: InlineRefTone =
    ref.kind === "person" || ref.kind === "agent" ? "mention" : "ref";
  return {
    icon: channel ? "#" : null,
    label: channel ? ref.label : refText(ref),
    tone,
  };
};

export const refElement = (doc: Document, ref: PromptRefTarget) => {
  const element = doc.createElement("span");
  element.setAttribute(TOKEN_ATTRIBUTE, REF_TOKEN);
  element.setAttribute("data-kind", ref.kind);
  element.setAttribute("data-value", ref.id);
  element.setAttribute("data-label", ref.label);
  element.setAttribute("contenteditable", "false");
  const { icon, label, tone } = refFace(ref);
  element.className = inlineRefClass(tone);
  element.replaceChildren(...inlineRefChildren(doc, icon, label));
  return element;
};

const clockGlyph = (doc: Document) => {
  const glyph = doc.createElement("span");
  glyph.className = INLINE_REF_ICON;
  glyph.setAttribute("aria-hidden", "true");
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  const face = doc.createElementNS(SVG, "circle");
  face.setAttribute("cx", "8");
  face.setAttribute("cy", "8");
  face.setAttribute("r", "6.25");
  const hands = doc.createElementNS(SVG, "path");
  hands.setAttribute("d", "M8 4.75V8l2.25 1.5");
  svg.append(face, hands);
  glyph.append(svg);
  return glyph;
};

const timeElement = (doc: Document, phrase: string) => {
  const element = doc.createElement("span");
  element.setAttribute(TOKEN_ATTRIBUTE, TIME_TOKEN);
  element.setAttribute("data-label", phrase);
  element.setAttribute("contenteditable", "false");
  element.setAttribute("role", "button");
  element.className = `${inlineRefClass("ref")} cursor-pointer`;
  element.replaceChildren(clockGlyph(doc), phrase);
  return element;
};

const isTimeToken = (element: Element) =>
  element.getAttribute(TOKEN_ATTRIBUTE) === TIME_TOKEN;

export const timeTokenOf = (target: EventTarget | null) =>
  target instanceof Element
    ? target.closest(`[${TOKEN_ATTRIBUTE}="${TIME_TOKEN}"]`)
    : null;

export const retime = (element: Element, phrase: string) => {
  const was = element.getAttribute("data-label") ?? "";
  const next = CAPITAL.test(was)
    ? `${phrase[0]?.toUpperCase()}${phrase.slice(1)}`
    : phrase;
  element.setAttribute("data-label", next);
  element.replaceChildren(clockGlyph(element.ownerDocument), next);
};

const withTimes = (doc: Document, text: string) => {
  const parts: (Node | string)[] = [];
  let at = 0;
  for (const match of text.matchAll(WRITTEN_TIME)) {
    parts.push(text.slice(at, match.index), timeElement(doc, match[0]));
    at = match.index + match[0].length;
  }
  parts.push(text.slice(at));
  return parts.filter((part) => part !== "");
};

const textNodesOf = (root: Node): Text[] =>
  [...root.childNodes].flatMap((child) => {
    if (child.nodeType === TEXT_NODE) {
      return [child as Text];
    }
    return child.nodeType === ELEMENT_NODE &&
      !(child as Element).hasAttribute(TOKEN_ATTRIBUTE)
      ? textNodesOf(child)
      : [];
  });

export const wrapTimes = (root: Node) =>
  textNodesOf(root).filter((node) => {
    const [match] = (node.textContent ?? "").matchAll(TYPED_TIME);
    if (match === undefined) {
      return false;
    }
    const phrase = node.splitText(match.index);
    phrase.splitText(match[0].length);
    phrase.replaceWith(timeElement(node.ownerDocument, match[0]));
    return true;
  }).length > 0;

const readTarget = (element: Element) =>
  element.getAttribute(TOKEN_ATTRIBUTE) === REF_TOKEN
    ? Option.getOrNull(
        decodeTarget({
          kind: element.getAttribute("data-kind"),
          id: element.getAttribute("data-value"),
          label: element.getAttribute("data-label"),
        })
      )
    : null;

interface Reading {
  readonly refs: PromptRef[];
  text: string;
}

const readInto = (parent: Node, out: Reading) => {
  for (const child of parent.childNodes) {
    if (child.nodeType === TEXT_NODE) {
      out.text += plainSpaces(child.textContent ?? "");
      continue;
    }
    if (child.nodeType !== ELEMENT_NODE) {
      continue;
    }
    const element = child as Element;
    if (isTimeToken(element)) {
      out.text += element.getAttribute("data-label") ?? "";
      continue;
    }
    const target = readTarget(element);
    if (target !== null) {
      const start = out.text.length;
      out.text += refText(target);
      out.refs.push({ ...target, start, end: out.text.length });
      continue;
    }
    const tag = element.tagName.toUpperCase();
    if (tag === "BR") {
      out.text += "\n";
      continue;
    }
    if (LINE_TAGS.has(tag) && out.text !== "" && !out.text.endsWith("\n")) {
      out.text += "\n";
    }
    readInto(element, out);
  }
};

export const readPrompt = (root: Node): PromptValue => {
  const out: Reading = { refs: [], text: "" };
  readInto(root, out);
  const lead = out.text.length - out.text.trimStart().length;
  return {
    refs: out.refs.map((ref) => ({
      ...ref,
      start: ref.start - lead,
      end: ref.end - lead,
    })),
    text: out.text.trim(),
  };
};

export const writePrompt = (doc: Document, { refs, text }: PromptValue) => {
  const fragment = doc.createDocumentFragment();
  const end = refs.reduce((at, ref) => {
    fragment.append(
      ...withTimes(doc, text.slice(at, ref.start)),
      refElement(doc, ref)
    );
    return ref.end;
  }, 0);
  fragment.append(...withTimes(doc, text.slice(end)));
  return fragment;
};
