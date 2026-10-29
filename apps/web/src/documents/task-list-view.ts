import type { NodeViewConstructor } from "@milkdown/kit/prose/view";

export const taskListView: NodeViewConstructor = (node, view, getPos) => {
  const dom = document.createElement("li");
  const contentDOM = document.createElement("div");
  if (typeof node.attrs.checked !== "boolean") {
    dom.append(contentDOM);
    return { dom, contentDOM };
  }
  dom.className = "document-task";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = node.attrs.checked;
  checkbox.contentEditable = "false";
  checkbox.setAttribute("aria-label", node.textContent || "Task");
  checkbox.addEventListener("change", () => {
    const pos = getPos();
    if (pos === undefined || !view.editable) {
      return;
    }
    view.focus();
    view.dispatch(
      view.state.tr.setNodeAttribute(pos, "checked", checkbox.checked)
    );
  });
  dom.append(checkbox, contentDOM);
  return {
    dom,
    contentDOM,
    update: (updated) => {
      if (
        updated.type !== node.type ||
        typeof updated.attrs.checked !== "boolean"
      ) {
        return false;
      }
      checkbox.checked = updated.attrs.checked;
      checkbox.setAttribute("aria-label", updated.textContent || "Task");
      return true;
    },
    stopEvent: (event) => event.target === checkbox,
    ignoreMutation: (mutation) => mutation.target === checkbox,
  };
};
