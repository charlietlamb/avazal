import { expect, test } from "bun:test";
import { act } from "react";
import { useSearchDraft } from "@/components/chat/search/use-search-draft";
import { renderHook, withDom } from "@/testing/render-hook";

const debounce = () => act(() => Bun.sleep(250));

test("acknowledging a debounced search does not discard newer input", () =>
  withDom(async () => {
    let query = "";
    const published: string[] = [];
    const hook = await renderHook(() =>
      useSearchDraft({
        onQuery: (next) => published.push(next),
        onSubmit: (value) => value.trim(),
        query,
      })
    );
    try {
      await act(() => hook.current().type("old"));
      await debounce();
      await act(() => hook.current().type("new"));
      query = "old";
      await hook.rerender();
      expect(hook.current().draft).toBe("new");
      await debounce();
      expect(published).toEqual(["old", "new"]);
    } finally {
      await hook.unmount();
    }
  }));

test("external searches and direct submissions cancel pending navigation", () =>
  withDom(async () => {
    let query = "";
    const published: string[] = [];
    const hook = await renderHook(() =>
      useSearchDraft({
        onQuery: (next) => published.push(next),
        onSubmit: (value) => value.trim(),
        query,
      })
    );
    try {
      await act(() => hook.current().type("discard"));
      query = "history";
      await hook.rerender();
      expect(hook.current().draft).toBe("history");
      await debounce();
      await act(() => hook.current().type(" done "));
      await act(() => hook.current().submit());
      expect(hook.current().draft).toBe("done");
      await debounce();
      expect(published).toEqual([]);
    } finally {
      await hook.unmount();
    }
  }));
