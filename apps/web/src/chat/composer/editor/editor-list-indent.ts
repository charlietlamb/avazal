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

const splitAfter = (node: Element, list: Element) => {
  const tail = list.ownerDocument.createElement(list.nodeName);
  while (node.nextSibling !== null) {
    tail.append(node.nextSibling);
  }
  return tail.hasChildNodes() ? tail : null;
};

const lift = (item: Element, list: Element) => {
  const parent = list.parentElement;
  if (!isList(parent)) {
    const line = asLine(item);
    list.after(line);
    return { placed: line };
  }
  if (parent.nodeName === list.nodeName) {
    list.after(item);
    return { placed: item };
  }
  const own = list.ownerDocument.createElement(list.nodeName);
  own.append(item);
  const tail = splitAfter(list, parent);
  parent.after(own);
  if (tail !== null) {
    own.after(tail);
  }
  return { placed: item, own };
};

const outdent = (item: Element) => {
  const list = item.parentElement;
  if (!isList(list)) {
    return item;
  }
  const rest = splitAfter(item, list);
  const { placed, own } = lift(item, list);
  if (rest !== null) {
    placed.after(rest);
  }
  if (!list.hasChildNodes()) {
    list.remove();
  }
  if (own !== undefined) {
    joinNeighbours(own);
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
