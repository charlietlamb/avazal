import { type ComponentProps, lazy, use } from "react";
import {
  loadedRichEditor,
  loadRichEditor,
  loadSourceEditor,
} from "@/documents/editor/editor-preload";

export type DocumentMode = "edit" | "markdown";

export const MarkdownSourceEditor = lazy(() =>
  loadSourceEditor().then((module) => ({
    default: module.MarkdownSourceEditor,
  }))
);
type RichEditorProps = ComponentProps<
  typeof import("@/documents/editor/rich-document-editor").RichDocumentEditor
>;

export function RichDocumentEditor(props: RichEditorProps) {
  const editor = loadedRichEditor() ?? use(loadRichEditor());
  return <editor.RichDocumentEditor {...props} />;
}
