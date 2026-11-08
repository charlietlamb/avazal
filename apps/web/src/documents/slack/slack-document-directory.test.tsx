import { describe, expect, test } from "bun:test";
import { BOARD_ME, chatBoard } from "@avazal/fixtures/chat-boards";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import {
  API_DIRECTORY_BACKEND,
  type DirectoryBackend,
  DirectoryBackendContext,
} from "@/chat/directory/directory-backend";
import { peopleFixture } from "@/components/dev/chat/fixtures/chat-people-fixture";
import { SlackDocumentDirectory } from "@/documents/slack/slack-document-directory";
import { useSlackTokenLabels } from "@/documents/slack/use-slack-token-labels";
import { renderHook, withDom } from "@/testing/render-hook";

const SETTLE_MS = 150;

const countingBackend = () => {
  const { people } = peopleFixture(chatBoard(new Date(2026, 9, 19, 10)));
  const calls = { profiles: [] as string[], resolved: [] as string[] };
  const backend: DirectoryBackend = {
    ...API_DIRECTORY_BACKEND,
    fetchProfile: (workspaceId, memberId) => {
      calls.profiles.push(memberId);
      return people.fetchProfile(workspaceId, memberId);
    },
    resolveMembers: (_workspaceId, memberIds) => {
      calls.resolved.push(...memberIds);
      return Promise.resolve();
    },
  };
  return { backend, calls };
};

const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, SETTLE_MS)));

describe("Slack token labels in a document", () => {
  test("an unknown mentioned member is looked up once", () =>
    withDom(async () => {
      const { backend, calls } = countingBackend();
      const rendered = await renderHook(
        () => useSlackTokenLabels().member(BOARD_ME),
        (children) => (
          <QueryClientProvider client={new QueryClient()}>
            <DirectoryBackendContext value={backend}>
              <SlackDocumentDirectory
                markdown={`Thanks <@${BOARD_ME}>`}
                workspaceId={ChatWorkspaceId.make("chws_autumn")}
              >
                {children}
              </SlackDocumentDirectory>
            </DirectoryBackendContext>
          </QueryClientProvider>
        )
      );
      await settle();
      expect(calls.profiles).toEqual([BOARD_ME]);
      expect(calls.resolved).toEqual([]);
      expect(rendered.current()).toBe("Charlie Lamb");
      await rendered.unmount();
    }));
});
