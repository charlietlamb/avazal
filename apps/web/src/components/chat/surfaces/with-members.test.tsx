import { expect, test } from "bun:test";
import { person } from "@avazal/fixtures/chat-board-builders";
import type { Member } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  type ChatDirectory,
  ChatDirectoryContext,
  useChatDirectory,
} from "@/components/chat/shell/chat-context";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { renderHook, withDom } from "@/testing/render-hook";

const workspaceId = ChatWorkspaceId.make("chws_members");
const parent: Member = { workspaceId, ...person("U0PARENT", "Parent", "") };
const extra: Member = { workspaceId, ...person("U0EXTRA", "Extra", "") };
const supplied = [{ ...parent, name: "Stale parent" }, extra];
const directory: ChatDirectory = {
  capabilities: null,
  connectable: [],
  conversations: new Map(),
  emoji: new Map(),
  historyDays: 90,
  me: parent.externalId,
  members: new Map([[parent.externalId, parent]]),
  now: new Date(0),
  orgs: [],
  ownAppId: null,
  plan: null,
  provider: "slack",
  sendingPaused: false,
  withFiles: false,
  workspaceId,
  workspaceName: "Workspace",
};

function Draft() {
  const [title, setTitle] = useState("");
  return (
    <input
      aria-label="Item title"
      onInput={(event) => setTitle(event.currentTarget.value)}
      value={title}
    />
  );
}

test.each([false, true])(
  "preserves a child's draft across member loading transitions (initially populated: %s)",
  (populated) =>
    withDom(async (window) => {
      const host = document.createElement("div");
      const root = createRoot(host);
      const render = (members: readonly Member[]) =>
        act(() =>
          root.render(
            <ChatDirectoryContext value={directory}>
              <WithMembers members={members}>
                <Draft />
              </WithMembers>
            </ChatDirectoryContext>
          )
        );
      try {
        await render(populated ? supplied : []);
        const input = host.querySelector("input");
        if (input === null) {
          throw new Error("Expected the draft input");
        }
        await act(() => {
          input.value = "Private reference revocation";
          input.dispatchEvent(new window.Event("input", { bubbles: true }));
        });
        expect(input.value).toBe("Private reference revocation");
        for (const members of populated ? [[], supplied] : [supplied, []]) {
          await render(members);
          expect(host.querySelector("input")?.value).toBe(
            "Private reference revocation"
          );
          expect(host.querySelector("input")).toBe(input);
        }
      } finally {
        await act(() => root.unmount());
      }
    })
);

test("merges supplied members without replacing parent directory members", () =>
  withDom(async () => {
    let members: readonly Member[] = [];
    const view = await renderHook(useChatDirectory, (children) => (
      <ChatDirectoryContext value={directory}>
        <WithMembers members={members}>{children}</WithMembers>
      </ChatDirectoryContext>
    ));
    try {
      for (const next of [[], supplied, []]) {
        members = next;
        await view.rerender();
        const current = view.current();
        expect(current.members.get(parent.externalId)).toBe(parent);
        expect(current.members.get(extra.externalId)).toBe(
          next.length === 0 ? undefined : extra
        );
        expect({ ...current, members: directory.members }).toEqual(directory);
      }
      expect(directory.members.size).toBe(1);
    } finally {
      await view.unmount();
    }
  }));
