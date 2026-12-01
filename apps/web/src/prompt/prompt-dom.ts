import {
  type PromptRef,
  PromptRefTarget,
  refSigil,
  refText,
} from "@avazal/schema/ambient/triggers/prompt";
import {
  type InlineRefTone,
  inlineRefChildren,
  inlineRefClass,
} from "@avazal/ui/lib/text/inline-ref";
import { Option, Schema } from "effect";
import { plainSpaces } from "@/chat/composer/editor/chars";
import { TOKEN_ATTRIBUTE } from "@/chat/composer/editor/composer-tokens";

export interface PromptValue {
  readonly refs: readonly PromptRef[];
  readonly text: string;
}

export const EMPTY_PROMPT: PromptValue = { refs: [], text: "" };

const REF_TOKEN = "Ref";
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
    fragment.append(text.slice(at, ref.start), refElement(doc, ref));
    return ref.end;
  }, 0);
  fragment.append(text.slice(end));
  return fragment;
};
