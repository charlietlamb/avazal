import { expect, test } from "bun:test";
import { SlackUsergroupId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { mrkdwnToRichText } from "@avazal/slack/mapping/mrkdwn/mrkdwn";
import { installDom } from "@avazal/ui/lib/test-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { chatKeys } from "@/chat/data/chat-keys";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";
import { RichTextView } from "@/components/chat/rich-text";

const withRichText = async (
  run: (fixture: {
    readonly host: ReturnType<Window["document"]["createElement"]>;
    readonly render: (content: RichText) => Promise<void>;
    readonly window: Window;
  }) => Promise<void>
) => {
  const { restore, window } = installDom();
  const client = new QueryClient();
  const host = window.document.createElement("div");
  window.document.body.append(host);
  const root = createRoot(host as unknown as HTMLElement);
  const render = async (content: RichText) => {
    await act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <RichTextContext value={{ state: { jumbo: false, links: "text" } }}>
            <RichTextView content={content} />
          </RichTextContext>
        </QueryClientProvider>
      )
    );
  };
  client.setQueryData(chatKeys.directory(null, "usergroups"), {
    usergroups: [
      { externalId: "S0FIRST", handle: "first", memberIds: [] },
      { externalId: "S0SECOND", handle: "second", memberIds: [] },
    ],
    members: [],
  });
  try {
    await run({ host, render, window });
  } finally {
    await act(() => root.unmount());
    client.clear();
    await restore();
  }
};

test("an open context menu cannot act on a link that replaced its target", () =>
  withRichText(async ({ host, render, window }) => {
    const isOpen = () => host.querySelector("[data-popup-open]") !== null;
    await render(mrkdwnToRichText("<https://example.com/first|Open>"));
    await act(() => {
      host.querySelector("a")?.dispatchEvent(
        new window.MouseEvent("contextmenu", {
          bubbles: true,
          button: 2,
          cancelable: true,
          composed: true,
        })
      );
    });
    expect(isOpen()).toBe(true);

    await render(mrkdwnToRichText("<https://example.com/second|Open>"));

    expect(isOpen()).toBe(false);
    expect(host.querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com/second"
    );
  }));

const groupMention = (id: string): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [{ _tag: "GroupMention", groupId: SlackUsergroupId.make(id) }],
    },
  ],
});

test("an open group popover cannot switch to a different group after an edit", () =>
  withRichText(async ({ host, render }) => {
    const trigger = () => host.querySelector("button");
    await render(groupMention("S0FIRST"));
    await act(() => trigger()?.click());
    expect(trigger()?.getAttribute("aria-expanded")).toBe("true");

    await render(groupMention("S0SECOND"));

    expect(trigger()?.textContent).toBe("@second");
    expect(trigger()?.getAttribute("aria-expanded")).toBe("false");
  }));
