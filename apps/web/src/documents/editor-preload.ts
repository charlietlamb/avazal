type RichEditorModule = typeof import("@/documents/rich-document-editor");

let richEditor: RichEditorModule | null = null;

export const loadRichEditor = () =>
  import("@/documents/rich-document-editor").then((module) => {
    richEditor = module;
    return module;
  });

export const loadedRichEditor = () => richEditor;

export const loadSourceEditor = () =>
  import("@/documents/markdown-source-editor");

const quietly = (load: () => Promise<unknown>) => () => {
  load().catch(() => undefined);
};

export const preloadRichEditor = quietly(loadRichEditor);

export const preloadSourceEditor = quietly(loadSourceEditor);
