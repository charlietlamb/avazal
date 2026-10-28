import {
  defaultValueCtx,
  Editor,
  editorViewOptionsCtx,
  prosePluginsCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import { history } from "@milkdown/kit/plugin/history";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { Plugin } from "@milkdown/kit/prose/state";
import { Milkdown, useEditor } from "@milkdown/react";
import { useEffectEvent } from "react";
import "@/documents/documents.css";

interface Props {
  readonly onChange: (value: string) => void;
  readonly value: string;
}

export function RichEditor({ value, onChange }: Props) {
  const change = useEffectEvent(onChange);
  useEditor(
    (root) =>
      Editor.make()
        .config((ctx) => {
          ctx.set(rootCtx, root);
          ctx.set(defaultValueCtx, value);
          ctx.update(editorViewOptionsCtx, (options) => ({
            ...options,
            attributes: {
              role: "textbox",
              "aria-label": "Document editor",
              "aria-multiline": "true",
            },
          }));
          ctx.update(prosePluginsCtx, (plugins) => [
            ...plugins,
            new Plugin({
              view: () => ({
                update: (view, previous) => {
                  if (view.hasFocus() && !view.state.doc.eq(previous.doc)) {
                    change(ctx.get(serializerCtx)(view.state.doc));
                  }
                },
              }),
            }),
          ]);
        })
        .use(commonmark)
        .use(gfm)
        .use(history),
    []
  );
  return <Milkdown />;
}
