import {
  defaultValueCtx,
  Editor,
  editorViewOptionsCtx,
  prosePluginsCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import { history } from "@milkdown/kit/plugin/history";
import {
  commonmark,
  remarkPreserveEmptyLinePlugin,
} from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { Plugin } from "@milkdown/kit/prose/state";
import { Milkdown, useEditor } from "@milkdown/react";
import { useEffectEvent, useState } from "react";
import { readEditorSelection } from "@/documents/editor-selection";
import { taskListView } from "@/documents/task-list-view";
import "@/documents/documents.css";
import {
  type EditorSelection,
  EditorSelectionToolbar,
} from "@/documents/editor-selection-toolbar";

const markdownPreset = commonmark.filter(
  (plugin) =>
    plugin !== remarkPreserveEmptyLinePlugin.plugin &&
    plugin !== remarkPreserveEmptyLinePlugin.options
);

interface Props {
  readonly onChange: (value: string) => void;
  readonly value: string;
}

export function RichEditor({ value, onChange }: Props) {
  const change = useEffectEvent(onChange);
  const [selection, setSelection] = useState<EditorSelection | null>(null);
  const { get } = useEditor(
    (root) =>
      Editor.make()
        .config((ctx) => {
          ctx.set(rootCtx, root);
          ctx.set(defaultValueCtx, value);
          ctx.update(editorViewOptionsCtx, (options) => ({
            ...options,
            handleKeyDown: (view, event) => {
              if (event.altKey && event.key === "F10") {
                view.dom
                  .closest("[data-rich-editor]")
                  ?.querySelector<HTMLElement>("[aria-label='Text style']")
                  ?.focus();
                return true;
              }
              return false;
            },
            attributes: {
              role: "textbox",
              "aria-label": "Document editor",
              "aria-multiline": "true",
            },
          }));
          ctx.update(prosePluginsCtx, (plugins) => [
            ...plugins,
            new Plugin({
              props: { nodeViews: { list_item: taskListView } },
              view: () => ({
                update: (view, previous) => {
                  setSelection(readEditorSelection(view));
                  if (view.hasFocus() && !view.state.doc.eq(previous.doc)) {
                    change(ctx.get(serializerCtx)(view.state.doc));
                  }
                },
              }),
            }),
          ]);
        })
        .use(markdownPreset)
        .use(gfm)
        .use(history),
    []
  );
  return (
    <div className="relative" data-rich-editor>
      <Milkdown />
      {selection === null ? null : (
        <EditorSelectionToolbar getEditor={get} selection={selection} />
      )}
    </div>
  );
}
