import { expect, mock, test } from "bun:test";
import type { DraftRecipients } from "@avazal/schema/mail/ai";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { useReplyRecipients } from "@/mail/compose/recipients/use-reply-recipients";
import { withDom } from "@/testing/render-hook";

const initial = { to: ["sam@ortiz.test"], cc: [] };
const cc = ["maya@northbeam.vc"];

function RecipientField({
  onChange,
}: {
  readonly onChange: (recipients: DraftRecipients) => void;
}) {
  const { form } = useReplyRecipients({ initial, onChange });
  return (
    <form.Field name="cc">
      {(field) => (
        <button onClick={() => field.handleChange(cc)} type="button">
          Add Cc
        </button>
      )}
    </form.Field>
  );
}

test("recipient edits notify the latest callback after a rerender", () =>
  withDom(async () => {
    const first = mock(() => undefined);
    const latest = mock(() => undefined);
    const client = new QueryClient();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const render = (onChange: (recipients: DraftRecipients) => void) =>
      act(() =>
        root.render(
          <QueryClientProvider client={client}>
            <RecipientField onChange={onChange} />
          </QueryClientProvider>
        )
      );
    try {
      await render(first);
      const button = container.querySelector("button");
      await render(latest);
      expect(button).not.toBeNull();
      expect(container.querySelector("button")).toBe(button);
      await act(() => button?.click());
      expect(first).not.toHaveBeenCalled();
      expect(latest).toHaveBeenCalledTimes(1);
      expect(latest).toHaveBeenCalledWith({ to: initial.to, cc });
    } finally {
      await act(() => root.unmount());
    }
  }));
