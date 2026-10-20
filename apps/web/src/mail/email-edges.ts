const INVISIBLE = /[\s ​-‍﻿]+/g;

const hasImage = (node: Node) =>
  node.nodeName === "IMG" ||
  ((node.nodeType === Node.ELEMENT_NODE ||
    node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) &&
    (node as ParentNode).querySelector("img") !== null);

export const isBlank = (node: Node) =>
  (node.textContent ?? "").replace(INVISIBLE, "") === "" && !hasImage(node);

type Edge = "firstChild" | "lastChild";

const BLOCKS = new Set([
  "ADDRESS",
  "BLOCKQUOTE",
  "CENTER",
  "DIV",
  "DL",
  "FIGURE",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "OL",
  "P",
  "PRE",
  "TABLE",
  "UL",
]);

const trimEdge = (parent: Element, edge: Edge) => {
  for (
    let node = parent[edge];
    node !== null && isBlank(node);
    node = parent[edge]
  ) {
    node.remove();
  }
  const kept = parent[edge];
  if (kept !== null && kept.nodeType === Node.ELEMENT_NODE) {
    trimEdge(kept as Element, edge);
  }
};

export const trimBlankEdges = (root: Element) => {
  const body = root.querySelector("body");
  if (body !== null) {
    trimEdge(body, "lastChild");
    trimEdge(body, "firstChild");
  }
};

const flushEdge = (
  body: Element,
  child: "firstElementChild" | "lastElementChild",
  margin: "margin-top" | "margin-bottom"
) => {
  for (
    let element = body[child];
    element !== null && BLOCKS.has(element.tagName);
    element = element[child]
  ) {
    (element as HTMLElement).style?.setProperty(margin, "0", "important");
  }
};

export const flushEdgeMargins = (root: Element) => {
  const body = root.querySelector("body");
  if (body !== null) {
    flushEdge(body, "firstElementChild", "margin-top");
    flushEdge(body, "lastElementChild", "margin-bottom");
  }
};
