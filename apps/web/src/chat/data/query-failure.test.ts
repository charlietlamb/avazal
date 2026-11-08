import { describe, expect, test } from "bun:test";
import { useSettledFailure } from "@/chat/data/query-failure";
import { renderHook, withDom } from "@/testing/render-hook";

interface Source {
  data?: unknown;
  error: unknown;
  failureReason?: unknown;
}

const refetch = () => Promise.resolve();

describe("settled load failure", () => {
  test("stays while a refetch resets the query to pending, and clears on data", () =>
    withDom(async () => {
      const failed = new Error("unreachable");
      const state: Source = { error: null };
      let scope = "chcv_design";
      const rendered = await renderHook(() =>
        useSettledFailure({ ...state, refetch }, scope)
      );
      expect(rendered.current()).toBeNull();
      state.error = failed;
      await rendered.rerender();
      expect(rendered.current()?.error).toBe(failed);
      state.error = null;
      await rendered.rerender();
      expect(rendered.current()?.error).toBe(failed);
      scope = "chcv_general";
      await rendered.rerender();
      expect(rendered.current()).toBeNull();
      scope = "chcv_design";
      state.error = failed;
      await rendered.rerender();
      state.error = null;
      state.data = { messages: [] };
      await rendered.rerender();
      expect(rendered.current()).toBeNull();
      state.data = undefined;
      await rendered.rerender();
      expect(rendered.current()).toBeNull();
      await rendered.unmount();
    }));

  test("shows the first failed attempt while retries continue", () =>
    withDom(async () => {
      const failed = new Error("unreachable");
      const state: Source = { error: null, failureReason: null };
      const rendered = await renderHook(() =>
        useSettledFailure({ ...state, refetch }, "chcv_design")
      );
      expect(rendered.current()).toBeNull();
      state.failureReason = failed;
      await rendered.rerender();
      expect(rendered.current()?.error).toBe(failed);
      state.failureReason = null;
      await rendered.rerender();
      expect(rendered.current()?.error).toBe(failed);
      await rendered.unmount();
    }));
});
