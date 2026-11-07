import { lazy, useState } from "react";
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
const LazyRichDocumentEditor = lazy(() =>
  loadRichEditor().then((module) => ({
    default: module.RichDocumentEditor,
  }))
);
const richDocumentEditor = () =>
  loadedRichEditor()?.RichDocumentEditor ?? LazyRichDocumentEditor;

/* Chosen once per mount: swapping the lazy wrapper for the loaded module on a later render would remount the editor and drop its focus mid-typing. */
export const useRichDocumentEditor = () => useState(richDocumentEditor)[0];
