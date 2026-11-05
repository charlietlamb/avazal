import { lazy } from "react";
import {
  loadedRichEditor,
  loadRichEditor,
  loadSourceEditor,
} from "@/documents/editor-preload";

export type DocumentMode = "edit" | "markdown";

export const MarkdownSourceEditor = lazy(() =>
  loadSourceEditor().then((module) => ({
    default: module.MarkdownSourceEditor,
  }))
);
const LazyRichDocumentEditor = lazy(() =>
  loadRichEditor().then((module) => ({
    default: module.RichDocumentEditor,
  }))
);
export const richDocumentEditor = () =>
  loadedRichEditor()?.RichDocumentEditor ?? LazyRichDocumentEditor;
