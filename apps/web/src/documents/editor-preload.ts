export const loadRichEditor = () => import("@/documents/rich-document-editor");

export const loadSourceEditor = () =>
  import("@/documents/markdown-source-editor");

const quietly = (load: () => Promise<unknown>) => () => {
  load().catch(() => undefined);
};

export const preloadRichEditor = quietly(loadRichEditor);

export const preloadSourceEditor = quietly(loadSourceEditor);
