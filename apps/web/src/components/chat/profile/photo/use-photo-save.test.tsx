import { expect, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatOperations } from "@avazal/schema/chat/operations/operations";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  API_DIRECTORY_BACKEND,
  type DirectoryBackend,
  DirectoryBackendContext,
} from "@/chat/directory/directory-backend";
import { usePhotoSave } from "@/components/chat/profile/photo/use-photo-save";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { ApiError } from "@/lib/network/api";

const PREPARE_FAILED =
  "Could not prepare or save this photo. Check the result before trying again.";

type Submit = ReturnType<typeof usePhotoSave>["submit"];

const withDom = async (run: (window: Window) => Promise<void>) => {
  const window = new Window();
  const globals = ["window", "document", "IS_REACT_ACT_ENVIRONMENT"] as const;
  const previous = globals.map((name) =>
    Object.getOwnPropertyDescriptor(globalThis, name)
  );
  const install = [window, window.document, true];
  for (const [index, name] of globals.entries()) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: install[index],
    });
  }
  try {
    await run(window);
  } finally {
    for (const [index, name] of globals.entries()) {
      const descriptor = previous[index];
      if (descriptor === undefined) {
        Reflect.deleteProperty(globalThis, name);
      } else {
        Object.defineProperty(globalThis, name, descriptor);
      }
    }
    await window.happyDOM.abort();
  }
};

const renderSave = async (
  window: Window,
  setMyPhoto: DirectoryBackend["setMyPhoto"]
) => {
  const errors: (string | null)[] = [];
  const done: true[] = [];
  const hook: { submit: Submit | null } = { submit: null };
  function Probe() {
    hook.submit = usePhotoSave({
      onDone: () => done.push(true),
      onError: (message) => errors.push(message),
    }).submit;
    return null;
  }
  const directory = {
    workspaceId: ChatWorkspaceId.make("chws_photo"),
    operations: { profilePhoto: { _tag: "Available" } },
  } as unknown as ChatDirectory & { operations: ChatOperations };
  const wrap = (children: ReactNode) => (
    <QueryClientProvider client={new QueryClient()}>
      <DirectoryBackendContext value={{ ...API_DIRECTORY_BACKEND, setMyPhoto }}>
        <ChatDirectoryContext value={directory}>
          {children}
        </ChatDirectoryContext>
      </DirectoryBackendContext>
    </QueryClientProvider>
  );
  const root = createRoot(window.document.createElement("div") as never);
  await act(() => root.render(wrap(<Probe />)));
  const submit = (source: HTMLCanvasElement | null) =>
    act(() => hook.submit?.(source));
  return { done, errors, root, submit };
};

test("a server failure is not reported as a prepare failure", () =>
  withDom(async (window) => {
    const view = await renderSave(window, () =>
      Promise.reject(new ApiError("/photo", 400))
    );
    await view.submit(null);
    expect(view.errors).toEqual([null]);
    expect(view.done).toEqual([]);
    await act(() => view.root.unmount());
  }));

test("a canvas that cannot be encoded reports a prepare failure, and the next submit clears it", () =>
  withDom(async (window) => {
    const view = await renderSave(window, () =>
      Promise.reject(new ApiError("/photo", 400))
    );
    const blank = {
      toBlob: (callback: (blob: Blob | null) => void) => callback(null),
    } as unknown as HTMLCanvasElement;
    await view.submit(blank);
    await view.submit(null);
    expect(view.errors).toEqual([null, PREPARE_FAILED, null]);
    await act(() => view.root.unmount());
  }));
