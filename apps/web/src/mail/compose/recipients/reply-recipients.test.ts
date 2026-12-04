import { describe, expect, mock, test } from "bun:test";
import { useField } from "@tanstack/react-form";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { commitTyped } from "@/mail/compose/compose-send";
import {
  REPLY_ROWS,
  useReplyRecipients,
} from "@/mail/compose/recipients/use-reply-recipients";
import { renderHook, withDom } from "@/testing/render-hook";

const known = [{ name: "Maya Chen", email: "maya@northbeam.vc" }];

describe("reply recipients at send", () => {
  test("sends exactly the chips the user kept, plus an address still typed", () => {
    expect(
      commitTyped(
        REPLY_ROWS,
        { to: ["sam@ortiz.test"], cc: [] },
        { to: "", cc: "maya" },
        known
      )
    ).toEqual({
      kind: "ready",
      lists: { to: ["sam@ortiz.test"], cc: ["Maya Chen <maya@northbeam.vc>"] },
    });
  });

  test("a reply with every To removed does not send", () => {
    expect(
      commitTyped(
        REPLY_ROWS,
        { to: [], cc: ["sam@ortiz.test"] },
        { to: "", cc: "" },
        known
      )
    ).toEqual({
      kind: "blocked",
      message: "Add a recipient in To.",
      row: "to",
    });
  });

  test("an unknown name typed in Cc blocks the send on that row", () => {
    expect(
      commitTyped(
        REPLY_ROWS,
        { to: ["sam@ortiz.test"], cc: [] },
        { to: "", cc: "Nobody" },
        known
      )
    ).toMatchObject({ kind: "blocked", row: "cc" });
  });
});

test("recipient edits notify the latest callback after a rerender", () =>
  withDom(async () => {
    const first = mock(() => undefined);
    const latest = mock(() => undefined);
    let onChange = first;
    const initial = { to: ["sam@ortiz.test"], cc: [] };
    const client = new QueryClient();
    const rendered = await renderHook(
      () => {
        const { form } = useReplyRecipients({ initial, onChange });
        return useField({ form, name: "cc" });
      },
      (children) => createElement(QueryClientProvider, { client }, children)
    );

    try {
      const { handleChange } = rendered.current();
      onChange = latest;
      await rendered.rerender();
      await act(() => handleChange(["maya@northbeam.vc"]));
      expect(first).not.toHaveBeenCalled();
      expect(latest).toHaveBeenCalledTimes(1);
      expect(latest).toHaveBeenCalledWith({
        to: initial.to,
        cc: ["maya@northbeam.vc"],
      });
    } finally {
      await rendered.unmount();
    }
  }));
