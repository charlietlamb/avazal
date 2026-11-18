const LISTS = "ul, ol";

const depthOf = (root: Element, list: Element) => {
  let depth = 0;
  let parent = list.parentElement;
  while (parent !== null && parent !== root) {
    if (parent.matches(LISTS)) {
      depth += 1;
    }
    parent = parent.parentElement;
  }
  return depth;
};

export const expandListIndents = (root: Element, selection: Selection) => {
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  for (const list of root.querySelectorAll(
    "ul[data-indent], ol[data-indent]"
  )) {
    const indent = Number(list.getAttribute("data-indent")) || 0;
    list.removeAttribute("data-indent");
    for (let depth = depthOf(root, list); depth < indent; depth += 1) {
      const wrapper = root.ownerDocument.createElement(list.tagName);
      list.before(wrapper);
      wrapper.append(list);
    }
  }
  if (anchorNode !== null && focusNode !== null) {
    selection.setBaseAndExtent(
      anchorNode,
      anchorOffset,
      focusNode,
      focusOffset
    );
  }
};
