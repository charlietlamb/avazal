import type { Node } from "@milkdown/kit/prose/model";
import type { NodeViewConstructor } from "@milkdown/kit/prose/view";
import { $nodeSchema, $remark } from "@milkdown/kit/utils";
import { remarkCanvas } from "@/documents/canvas-remark";
import {
  NO_LABELS,
  readSlackToken,
  type SlackTokenLabels,
  slackTokenClass,
  slackTokenText,
} from "@/documents/slack-tokens";

const DEFAULT_OPEN = "::: {.callout}";
const DEFAULT_CLOSE = ":::";

const calloutSchema = $nodeSchema("callout", () => ({
  content: "block+",
  group: "block",
  defining: true,
  attrs: {
    open: { default: DEFAULT_OPEN, validate: "string" },
    close: { default: DEFAULT_CLOSE, validate: "string" },
    padded: { default: false, validate: "boolean" },
  },
  parseDOM: [
    {
      tag: "div[data-callout]",
      getAttrs: (dom: HTMLElement) => ({
        open: dom.dataset.open ?? DEFAULT_OPEN,
        close: dom.dataset.close ?? DEFAULT_CLOSE,
        padded: dom.dataset.padded === "true",
      }),
    },
  ],
  toDOM: (node: Node) => [
    "div",
    {
      "data-callout": "",
      "data-open": node.attrs.open,
      "data-close": node.attrs.close,
      "data-padded": String(node.attrs.padded),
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
          padded: node.padded,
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
          padded: node.attrs.padded,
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
  dom.className = slackTokenClass(token);
  dom.textContent = slackTokenText(token, labels, new Date());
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
    return [
      "span",
      { "data-slack-token": node.attrs.raw, class: slackTokenClass(token) },
      slackTokenText(token, NO_LABELS, new Date()),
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
