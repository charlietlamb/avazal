import type { Node } from "@milkdown/kit/prose/model";
import type { NodeViewConstructor } from "@milkdown/kit/prose/view";
import { CODE_BLOCK_CLASS, mountCodeCopy } from "@/documents/code-copy";

const languageOf = (node: Node): string | null => {
  const language = String(node.attrs.language ?? "");
  return language === "" ? null : language;
};

export const codeBlockView: NodeViewConstructor = (node) => {
  const dom = document.createElement("div");
  dom.className = CODE_BLOCK_CLASS;
  dom.dataset.codeBlock = "";
  const host = document.createElement("div");
  host.contentEditable = "false";
  host.dataset.codeCopy = "";
  const pre = document.createElement("pre");
  const code = document.createElement("code");
  code.spellcheck = false;
  pre.append(code);
  dom.append(host, pre);
  const copy = mountCodeCopy(host);
  const paint = (next: Node) => {
    const language = languageOf(next);
    if (language === null) {
      delete pre.dataset.language;
    } else {
      pre.dataset.language = language;
    }
    copy.render(next.textContent, language);
  };
  paint(node);
  const inHost = (target: EventTarget | null) =>
    target instanceof globalThis.Node && host.contains(target);
  return {
    dom,
    contentDOM: code,
    update: (next) => {
      if (next.type !== node.type) {
        return false;
      }
      paint(next);
      return true;
    },
    stopEvent: (event) => inHost(event.target),
    ignoreMutation: (mutation) =>
      mutation.type !== "selection" && inHost(mutation.target),
    destroy: copy.destroy,
  };
};
