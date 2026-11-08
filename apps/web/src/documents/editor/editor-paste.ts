import { parserCtx } from "@milkdown/kit/core";
import { Slice } from "@milkdown/kit/prose/model";
import { Plugin } from "@milkdown/kit/prose/state";
import { $prose } from "@milkdown/kit/utils";
import { richEditingIssue } from "@/documents/markdown/markdown-profile";

export const editorPaste = $prose(
  (ctx) =>
    new Plugin({
      props: {
        handlePaste: (view, event) => {
          const data = event.clipboardData;
          if (
            !data ||
            data.getData("text/html") ||
            view.state.selection.$from.parent.type.spec.code
          ) {
            return false;
          }
          const text = data.getData("text/plain");
          if (!text || richEditingIssue(text) !== null) {
            return false;
          }
          const doc = ctx.get(parserCtx)(text);
          view.dispatch(
            view.state.tr
              .replaceSelection(Slice.maxOpen(doc.content))
              .scrollIntoView()
          );
          return true;
        },
      },
    })
);
