type RichEditorModule =
  typeof import("@/documents/editor/rich-document-editor");

let richEditor: RichEditorModule | null = null;
let richEditorLoad: Promise<RichEditorModule> | undefined;

export const loadRichEditor = () =>
  (richEditorLoad ??= import("@/documents/editor/rich-document-editor").then(
    (module) => {
      richEditor = module;
      return module;
    },
    (error: unknown) => {
      richEditorLoad = undefined;
      throw error;
    }
  ));

export const loadedRichEditor = () => richEditor;

export const loadSourceEditor = () =>
  import("@/documents/markdown/markdown-source-editor");

const quietly = (load: () => Promise<unknown>) => () => {
  load().catch(() => undefined);
};

export const preloadRichEditor = quietly(loadRichEditor);

export const preloadSourceEditor = quietly(loadSourceEditor);
