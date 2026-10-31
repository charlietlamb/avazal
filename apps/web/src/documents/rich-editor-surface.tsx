import {
  defaultValueCtx,
  Editor,
  editorViewCtx,
  editorViewOptionsCtx,
  prosePluginsCtx,
  remarkStringifyOptionsCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import { history } from "@milkdown/kit/plugin/history";
import { listener, listenerCtx } from "@milkdown/kit/plugin/listener";
import { trailing } from "@milkdown/kit/plugin/trailing";
import {
  commonmark,
  insertHrInputRule,
  remarkPreserveEmptyLinePlugin,
} from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { Plugin } from "@milkdown/kit/prose/state";
import { Milkdown, useEditor } from "@milkdown/react";
import { useEffectEvent, useState } from "react";
import { editorInputRules } from "@/documents/editor-input-rules";
import { editorKeyDown } from "@/documents/editor-keydown";
import { openLinkAt } from "@/documents/editor-links";
import { editorPaste } from "@/documents/editor-paste";
import { readEditorSelection } from "@/documents/editor-selection";
import { taskListView } from "@/documents/task-list-view";
import "@/documents/documents.css";
import {
  type EditorSelection,
  EditorSelectionToolbar,
} from "@/documents/editor-selection-toolbar";

const markdownPreset = commonmark.filter(
  (plugin) =>
    plugin !== insertHrInputRule &&
    plugin !== remarkPreserveEmptyLinePlugin.plugin &&
    plugin !== remarkPreserveEmptyLinePlugin.options
);

interface Props {
  readonly onChange: (value: string) => void;
  readonly onReady?: () => void;
  readonly value: string;
}

export function RichEditor({ value, onChange, onReady }: Props) {
  const change = useEffectEvent(onChange);
  const ready = useEffectEvent(() => onReady?.());
  const [selection, setSelection] = useState<EditorSelection | null>(null);
  const { get } = useEditor(
    (root) =>
      Editor.make()
        .config((ctx) => {
          ctx.set(rootCtx, root);
          ctx.set(defaultValueCtx, value);
          ctx.update(remarkStringifyOptionsCtx, (options) => ({
            ...options,
            bullet: "-" as const,
          }));
          ctx.get(listenerCtx).mounted((mountedCtx) => {
            const view = mountedCtx.get(editorViewCtx);
            view.dispatch(view.state.tr.setMeta("addToHistory", false));
            ready();
          });
          ctx.update(editorViewOptionsCtx, (options) => ({
            ...options,
            handleKeyDown: editorKeyDown,
            attributes: {
              role: "textbox",
              "aria-label": "Document editor",
              "aria-multiline": "true",
            },
          }));
          ctx.update(prosePluginsCtx, (plugins) => [
            ...plugins,
            new Plugin({
              props: {
                nodeViews: { list_item: taskListView },
                handleClick: (_view, _pos, event) => openLinkAt(event),
              },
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
        .use(trailing)
        .use(listener)
        .use(editorInputRules)
        .use(editorPaste)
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
