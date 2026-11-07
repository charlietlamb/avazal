import {
  defaultValueCtx,
  Editor,
  editorViewCtx,
  editorViewOptionsCtx,
  prosePluginsCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import { history } from "@milkdown/kit/plugin/history";
import { listener, listenerCtx } from "@milkdown/kit/plugin/listener";
import { trailing } from "@milkdown/kit/plugin/trailing";
import type { Node } from "@milkdown/kit/prose/model";
import { Plugin } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { Milkdown, useEditor } from "@milkdown/react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { codeBlockView } from "@/documents/editor/code/code-block-view";
import {
  repaintSlackTokens,
  slackTokenView,
} from "@/documents/editor/editor-canvas-nodes";
import { codeHighlightPlugin } from "@/documents/editor/editor-code-highlight";
import {
  slackImageHrefAt,
  slackImageView,
} from "@/documents/editor/editor-images";
import { editorInputRules } from "@/documents/editor/editor-input-rules";
import { editorKeyDown } from "@/documents/editor/editor-keydown";
import { openHref, openLinkAt } from "@/documents/editor/editor-links";
import {
  configureMarkdown,
  markdownPlugins,
  withSourceEnding,
} from "@/documents/editor/editor-markdown";
import {
  caretAnchor,
  insertObjectLink,
  textBeforeCaret,
} from "@/documents/editor/editor-mentions";
import { editorPaste } from "@/documents/editor/editor-paste";
import { preservingSerializer } from "@/documents/editor/editor-preserve";
import { readEditorSelection } from "@/documents/editor/editor-selection";
import { useDocumentFileHref } from "@/documents/files/use-document-file-href";
import { openSlackTokenOnClick } from "@/documents/slack/slack-token-click";
import { useOpenSlackToken } from "@/documents/slack/use-open-slack-token";
import { useSlackTokenLabels } from "@/documents/slack/use-slack-token-labels";
import { taskListView } from "@/documents/task-list-view";
import { useObjectPicker } from "@/objects/object-picker";
import {
  openObjectOnClick,
  useOpenObjectLink,
} from "@/objects/use-open-object-link";
import "@/documents/documents.css";
import {
  type EditorSelection,
  EditorSelectionToolbar,
} from "@/documents/editor/editor-selection-toolbar";

interface Props {
  readonly onChange: (value: string) => void;
  readonly onReady?: () => void;
  readonly value: string;
}

export function RichEditor({ value, onChange, onReady }: Props) {
  const change = useEffectEvent(onChange);
  const ready = useEffectEvent(() => onReady?.());
  const [selection, setSelection] = useState<EditorSelection | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const serializeRef = useRef<((doc: Node) => string) | null>(null);
  const labels = useSlackTokenLabels();
  const labelsRef = useRef(labels);
  useEffect(() => {
    labelsRef.current = labels;
    const view = viewRef.current;
    if (view !== null) {
      repaintSlackTokens(view.dom, labels);
    }
  }, [labels]);
  const fileHref = useDocumentFileHref();
  const fileHrefRef = useRef(fileHref);
  useEffect(() => {
    fileHrefRef.current = fileHref;
  }, [fileHref]);
  const [anchor] = useState(() => caretAnchor(() => viewRef.current));
  const picker = useObjectPicker({
    container: () => viewRef.current?.dom ?? null,
    onPick: (picked) => {
      if (viewRef.current !== null) {
        insertObjectLink(viewRef.current, picked);
      }
    },
  });
  const pickerKey = useEffectEvent((event: KeyboardEvent) =>
    picker.onKeyDown(event)
  );
  const openObjectLink = openObjectOnClick(useOpenObjectLink());
  const openSlackToken = openSlackTokenOnClick(useOpenSlackToken());
  const openSlackImage = (event: MouseEvent) =>
    openHref(slackImageHrefAt(event, fileHrefRef.current));
  const clickLink = useEffectEvent(
    (event: MouseEvent) =>
      openSlackToken(event) ||
      openSlackImage(event) ||
      openObjectLink(event) ||
      openLinkAt(event)
  );
  const { get } = useEditor(
    (root) =>
      Editor.make()
        .config((ctx) => {
          ctx.set(rootCtx, root);
          ctx.set(defaultValueCtx, value);
          configureMarkdown(ctx, value);
          ctx.get(listenerCtx).mounted((mountedCtx) => {
            serializeRef.current = preservingSerializer(mountedCtx, value);
            const view = mountedCtx.get(editorViewCtx);
            view.dispatch(view.state.tr.setMeta("addToHistory", false));
            ready();
          });
          ctx.update(editorViewOptionsCtx, (options) => ({
            ...options,
            handleKeyDown: (view, event) =>
              pickerKey(event) || editorKeyDown(view, event),
            attributes: {
              role: "textbox",
              "aria-label": "Document editor",
              "aria-multiline": "true",
            },
          }));
          ctx.update(prosePluginsCtx, (plugins) => [
            ...plugins,
            codeHighlightPlugin(),
            new Plugin({
              props: {
                nodeViews: {
                  code_block: codeBlockView,
                  list_item: taskListView,
                  slack_token: slackTokenView(() => labelsRef.current),
                  image: slackImageView(() => fileHrefRef.current),
                },
                handleClick: (_view, _pos, event) => clickLink(event),
              },
              view: () => ({
                update: (view, previous) => {
                  viewRef.current = view;
                  setSelection(readEditorSelection(view));
                  picker.track(textBeforeCaret(view));
                  if (view.hasFocus() && !view.state.doc.eq(previous.doc)) {
                    change(
                      serializeRef.current?.(view.state.doc) ??
                        withSourceEnding(
                          value,
                          ctx.get(serializerCtx)(view.state.doc)
                        )
                    );
                  }
                },
              }),
            }),
          ]);
        })
        .use(markdownPlugins)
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
      {picker.menu(anchor)}
    </div>
  );
}
