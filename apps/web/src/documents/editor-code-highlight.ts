import {
  highlightCode,
  loadedHighlighter,
  loadHighlighter,
} from "@avazal/ui/lib/text/code-highlight";
import type { Node } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";

const key = new PluginKey<DecorationSet>("code-highlight");

const blockDecorations = (node: Node, start: number) => {
  const highlighter = loadedHighlighter();
  if (highlighter === null) {
    return [];
  }
  const language: unknown = node.attrs.language;
  const lines = highlightCode(
    highlighter,
    node.textContent,
    typeof language === "string" && language.length > 0 ? language : null
  );
  const decorations: Decoration[] = [];
  let at = start;
  for (const line of lines) {
    for (const run of line) {
      if (run.tone !== "plain" && run.text.length > 0) {
        decorations.push(
          Decoration.inline(at, at + run.text.length, { "data-tone": run.tone })
        );
      }
      at += run.text.length;
    }
    at += 1;
  }
  return decorations;
};

const decorate = (doc: Node) => {
  const decorations: Decoration[] = [];
  doc.descendants((node, position) => {
    if (node.type.name !== "code_block") {
      return true;
    }
    decorations.push(...blockDecorations(node, position + 1));
    return false;
  });
  return DecorationSet.create(doc, decorations);
};

export const codeHighlightPlugin = () =>
  new Plugin<DecorationSet>({
    key,
    state: {
      init: (_config, state) => decorate(state.doc),
      apply: (transaction, decorations) =>
        transaction.docChanged || transaction.getMeta(key) === true
          ? decorate(transaction.doc)
          : decorations,
    },
    props: {
      decorations: (state) => key.getState(state),
    },
    view: (view) => {
      if (loadedHighlighter() === null) {
        loadHighlighter().then(
          () => {
            if (!view.isDestroyed) {
              view.dispatch(view.state.tr.setMeta(key, true));
            }
          },
          () => undefined
        );
      }
      return {};
    },
  });
