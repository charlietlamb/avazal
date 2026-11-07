import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import type { MemberProfile } from "@avazal/schema/chat/api/read";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import {
  API_DIRECTORY_BACKEND,
  DirectoryBackendContext,
} from "@/chat/directory/directory-backend";
import { useJoinChannel } from "@/components/chat/directory/channels/use-join-channel";
import type { ChatFailureReport } from "@/components/chat/feedback/chat-toasts";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { useMeMutation } from "@/components/chat/status/use-my-profile";
import { toAppError } from "@/errors/app-error";
import { handledInline } from "@/errors/error-policy";
import { ApiError } from "@/lib/network/api";
import { renderHook, withDom } from "@/testing/render-hook";

const shown = spyOn(panelToasts, "show").mockImplementation(() => undefined);

afterEach(() => shown.mockClear());
afterAll(() => shown.mockRestore());

const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const rejected = () => Promise.reject(new ApiError("/chat", 400));

const harness = () => {
  const globalToasts: unknown[] = [];
  const client = new QueryClient({
    mutationCache: new MutationCache({
      onError: (error, _vars, _result, mutation) => {
        if (!handledInline(mutation.meta, toAppError(error))) {
          globalToasts.push(error);
        }
      },
    }),
  });
  const directory = {
    workspaceId: ChatWorkspaceId.make("chws_report"),
    me: null,
  } as unknown as ChatDirectory;
  const wrap = (children: ReactNode) => (
    <QueryClientProvider client={client}>
      <DirectoryBackendContext
        value={{ ...API_DIRECTORY_BACKEND, actOnConversation: rejected }}
      >
        <ChatDirectoryContext value={directory}>
          {children}
        </ChatDirectoryContext>
      </DirectoryBackendContext>
    </QueryClientProvider>
  );
  return { globalToasts, wrap };
};

const failProfile = (report: ChatFailureReport) =>
  withDom(async () => {
    const { globalToasts, wrap } = harness();
    const hook = await renderHook(
      () =>
        useMeMutation(
          (): Promise<MemberProfile> => rejected(),
          "Couldn't save your profile",
          report
        ),
      wrap
    );
    await act(() =>
      hook
        .current()
        .mutateAsync(null)
        .catch(() => undefined)
    );
    await settle();
    await hook.unmount();
    return {
      global: globalToasts.length,
      panel: shown.mock.calls.map(([, duration]) => duration),
    };
  });

const failJoin = (report: ChatFailureReport) =>
  withDom(async () => {
    const { globalToasts, wrap } = harness();
    const hook = await renderHook(() => useJoinChannel(report), wrap);
    await act(() =>
      hook
        .current()
        .mutateAsync(ConversationId.make("chcv_join"))
        .catch(() => undefined)
    );
    await settle();
    await hook.unmount();
    return {
      global: globalToasts.length,
      panel: shown.mock.calls.map(([, duration]) => duration),
    };
  });

test("a profile failure shown inside its dialog raises no toast", async () => {
  expect(await failProfile("inline")).toEqual({ global: 0, panel: [] });
});

test("a profile failure outside a dialog raises one failure toast", async () => {
  expect(await failProfile("toast")).toEqual({
    global: 0,
    panel: [Number.POSITIVE_INFINITY],
  });
});

test("a join failure in browse channels stays inline", async () => {
  expect(await failJoin("inline")).toEqual({ global: 0, panel: [] });
});

test("a join failure elsewhere raises one failure toast", async () => {
  expect(await failJoin("toast")).toEqual({
    global: 0,
    panel: [Number.POSITIVE_INFINITY],
  });
});
