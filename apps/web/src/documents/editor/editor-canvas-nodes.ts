import { fencedDivClass } from "@avazal/slack/canvas/canvas-fences";
import {
  INLINE_REF_ICON,
  inlineRefChildren,
} from "@avazal/ui/lib/text/inline-ref";
import type { Node } from "@milkdown/kit/prose/model";
import type { NodeViewConstructor } from "@milkdown/kit/prose/view";
import { $nodeSchema, $remark } from "@milkdown/kit/utils";
import { remarkCanvas } from "@/documents/canvas/canvas-remark";
import { slackTokenLinkData } from "@/documents/slack/slack-token-click";
import {
  NO_LABELS,
  readSlackToken,
  type SlackTokenLabels,
  slackTokenFace,
} from "@/documents/slack/slack-tokens";

const DEFAULT_OPEN = "::: {.callout}";
const DEFAULT_CLOSE = ":::";

const calloutSchema = $nodeSchema("callout", () => ({
  content: "block+",
  group: "block",
  defining: true,
  attrs: {
    open: { default: DEFAULT_OPEN, validate: "string" },
    close: { default: DEFAULT_CLOSE, validate: "string" },
    padStart: { default: false, validate: "boolean" },
    padEnd: { default: false, validate: "boolean" },
    tightBefore: { default: false, validate: "boolean" },
    tightAfter: { default: false, validate: "boolean" },
  },
  parseDOM: [
    {
      tag: "div[data-callout]",
      getAttrs: (dom: HTMLElement) => ({
        open: dom.dataset.open ?? DEFAULT_OPEN,
        close: dom.dataset.close ?? DEFAULT_CLOSE,
        padStart: dom.dataset.padStart === "true",
        padEnd: dom.dataset.padEnd === "true",
        tightBefore: dom.dataset.tightBefore === "true",
        tightAfter: dom.dataset.tightAfter === "true",
      }),
    },
  ],
  toDOM: (node: Node) => [
    "div",
    {
      "data-callout": "",
      "data-kind": fencedDivClass(node.attrs.open) ?? "callout",
      "data-open": node.attrs.open,
      "data-close": node.attrs.close,
      "data-pad-start": String(node.attrs.padStart),
      "data-pad-end": String(node.attrs.padEnd),
      "data-tight-before": String(node.attrs.tightBefore),
      "data-tight-after": String(node.attrs.tightAfter),
    },
    0,
  ],
  parseMarkdown: {
    match: ({ type }) => type === "callout",
    runner: (state, node, type) => {
      state
        .openNode(type, {
          open: node.open,
          close: node.close,
          padStart: node.padStart,
          padEnd: node.padEnd,
          tightBefore: node.tightBefore,
          tightAfter: node.tightAfter,
        })
        .next(node.children)
        .closeNode();
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === "callout",
    runner: (state, node) => {
      state
        .openNode("callout", undefined, {
          open: node.attrs.open,
          close: node.attrs.close,
          padStart: node.attrs.padStart,
          padEnd: node.attrs.padEnd,
          tightBefore: node.attrs.tightBefore,
          tightAfter: node.attrs.tightAfter,
        })
        .next(node.content)
        .closeNode();
    },
  },
}));

const paintSlackToken = (
  dom: HTMLElement,
  raw: string,
  labels: SlackTokenLabels
) => {
  const token = readSlackToken(raw);
  const { className, icon, label } = slackTokenFace(token, labels, new Date());
  dom.className = className;
  for (const [name, value] of Object.entries(slackTokenLinkData(token))) {
    dom.setAttribute(name, value);
  }
  dom.replaceChildren(...inlineRefChildren(dom.ownerDocument, icon, label));
};

const slackTokenSchema = $nodeSchema("slack_token", () => ({
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  attrs: { raw: { default: "", validate: "string" } },
  parseDOM: [
    {
      tag: "span[data-slack-token]",
      getAttrs: (dom: HTMLElement) => ({ raw: dom.dataset.slackToken ?? "" }),
    },
  ],
  toDOM: (node: Node) => {
    const token = readSlackToken(node.attrs.raw);
    const { className, icon, label } = slackTokenFace(
      token,
      NO_LABELS,
      new Date()
    );
    return [
      "span",
      {
        "data-slack-token": node.attrs.raw,
        ...slackTokenLinkData(token),
        class: className,
      },
      ...(icon === null
        ? []
        : [["span", { class: INLINE_REF_ICON, "aria-hidden": "true" }, icon]]),
      label,
    ];
  },
  parseMarkdown: {
    match: ({ type }) => type === "slackToken",
    runner: (state, node, type) => {
      state.addNode(type, { raw: node.value });
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === "slack_token",
    runner: (state, node) => {
      state.addNode("slackToken", undefined, node.attrs.raw);
    },
  },
}));

export const slackTokenView =
  (labels: () => SlackTokenLabels): NodeViewConstructor =>
  (node) => {
    const dom = document.createElement("span");
    dom.dataset.slackToken = node.attrs.raw;
    dom.contentEditable = "false";
    paintSlackToken(dom, node.attrs.raw, labels());
    return { dom, ignoreMutation: () => true };
  };

export const repaintSlackTokens = (
  root: HTMLElement,
  labels: SlackTokenLabels
) => {
  for (const dom of root.querySelectorAll<HTMLElement>("[data-slack-token]")) {
    paintSlackToken(dom, dom.dataset.slackToken ?? "", labels);
  }
};

export const canvasMarkdown = [
  $remark("remarkCanvas", () => remarkCanvas),
  calloutSchema,
  slackTokenSchema,
].flat();
