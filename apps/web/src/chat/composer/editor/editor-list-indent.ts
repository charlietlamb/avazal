const MAX_INDENT = 8;
const LISTS = new Set(["UL", "OL"]);

const isList = (node: Node | null): node is Element =>
  node !== null && LISTS.has(node.nodeName);

const indentOf = (root: Element, list: Element) => {
  let indent = 0;
  for (
    let parent = list.parentElement;
    parent !== null && parent !== root;
    parent = parent.parentElement
  ) {
    indent += isList(parent) ? 1 : 0;
  }
  return indent;
};

const joinNeighbours = (list: Element) => {
  const next = list.nextElementSibling;
  if (next !== null && next.nodeName === list.nodeName) {
    list.append(...next.childNodes);
    next.remove();
  }
  const previous = list.previousElementSibling;
  if (previous !== null && previous.nodeName === list.nodeName) {
    previous.append(...list.childNodes);
    list.remove();
  }
};

const indent = (root: Element, item: Element) => {
  const list = item.parentElement;
  if (!isList(list) || indentOf(root, list) >= MAX_INDENT) {
    return item;
  }
  const nested = root.ownerDocument.createElement(list.nodeName);
  item.replaceWith(nested);
  nested.append(item);
  joinNeighbours(nested);
  return item;
};

const asLine = (item: Element) => {
  const line = item.ownerDocument.createElement("div");
  line.append(...item.childNodes);
  if (line.textContent === "" && line.childElementCount === 0) {
    line.append(item.ownerDocument.createElement("br"));
  }
  item.remove();
  return line;
};

const outdent = (item: Element) => {
  const list = item.parentElement;
  if (!isList(list)) {
    return item;
  }
  const rest = item.ownerDocument.createElement(list.nodeName);
  while (item.nextSibling !== null) {
    rest.append(item.nextSibling);
  }
  const placed = isList(list.parentElement) ? item : asLine(item);
  list.after(placed);
  if (rest.hasChildNodes()) {
    placed.after(rest);
  }
  if (!list.hasChildNodes()) {
    list.remove();
  }
  return placed;
};

const selectedItems = (root: Element, range: Range) =>
  [...root.querySelectorAll("li")].filter((item) => range.intersectsNode(item));

export const shiftListItems = (
  root: Element,
  selection: Selection,
  direction: "indent" | "outdent"
) => {
  if (selection.rangeCount === 0) {
    return;
  }
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  const items = selectedItems(root, selection.getRangeAt(0));
  const placed = items.map((item) =>
    direction === "indent" ? indent(root, item) : outdent(item)
  );
  const first = placed[0];
  if (anchorNode?.isConnected && focusNode?.isConnected) {
    selection.setBaseAndExtent(
      anchorNode,
      anchorOffset,
      focusNode,
      focusOffset
    );
  } else if (first !== undefined) {
    selection.collapse(first, 0);
  }
};
