import { describe, expect, test } from "bun:test";
import { useRichDocumentEditor } from "@/documents/document/document-editors";
import {
  loadedRichEditor,
  loadRichEditor,
} from "@/documents/editor/editor-preload";
import { renderHook, withDom } from "@/testing/render-hook";

describe("rich document editor component", () => {
  test("stays the same component when the editor module loads after mount", () =>
    withDom(async () => {
      expect(loadedRichEditor()).toBeNull();
      const rendered = await renderHook(useRichDocumentEditor);
      const mounted = rendered.current();
      const module = await loadRichEditor();
      await rendered.rerender();
      expect(module.RichDocumentEditor).not.toBe(mounted);
      expect(rendered.current()).toBe(mounted);
      await rendered.unmount();

      const warmed = await renderHook(useRichDocumentEditor);
      expect(warmed.current()).toBe(module.RichDocumentEditor);
      await warmed.unmount();
    }));
});
