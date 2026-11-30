import { expect, test } from "bun:test";
import { person } from "@avazal/fixtures/chat-board-builders";
import type { Member } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { act, useId, useState } from "react";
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
  const id = useId();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  return (
    <dialog aria-label="New item" id={id} open>
      <input
        aria-label="Item title"
        onInput={(event) => setTitle(event.currentTarget.value)}
        value={title}
      />
      <button onClick={() => setMessage("Private message")} type="button">
        Attach message
      </button>
      <output>{message}</output>
    </dialog>
  );
}

test.each([
  false,
  true,
])("preserves the draft across member transitions (initially populated: %s)", (populated) =>
  withDom(async () => {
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
      const dialog = host.querySelector("dialog");
      const attach = host.querySelector("button");
      if (input === null || dialog === null || attach === null) {
        throw new Error("Expected the draft dialog and controls");
      }
      await act(() => {
        input.value = "Private reference revocation";
        const event = document.createEvent("Event");
        event.initEvent("input", true, false);
        input.dispatchEvent(event);
        attach.click();
      });
      await render(populated ? supplied : []);
      const expected = {
        title: "Private reference revocation",
        message: "Private message",
        dialogId: dialog.id,
      };
      const current = () => ({
        title: host.querySelector("input")?.value,
        message: host.querySelector("output")?.textContent,
        dialogId: host.querySelector("dialog")?.id,
      });
      expect(current()).toEqual(expected);
      for (const members of populated ? [[], supplied] : [supplied, []]) {
        await render(members);
        expect(current()).toEqual(expected);
        expect(host.querySelector("dialog")).toBe(dialog);
        expect(host.querySelector("input")).toBe(input);
      }
    } finally {
      await act(() => root.unmount());
    }
  }));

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
