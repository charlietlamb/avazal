import { expect, test } from "bun:test";
import type { ChatCapabilities } from "@avazal/schema/chat/chat";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { ApiError } from "@/lib/network/api";

const SLACK: ChatCapabilities = {
  presence: "poll-one",
  typing: "provider",
  readState: "write+poll",
  threadReadState: "avazal-only",
  threads: "all-conversations",
  customEmoji: true,
  scheduleSend: true,
  pins: true,
  bookmarks: true,
  canvases: true,
  lists: true,
  huddles: true,
  linkOut: { label: "Slack" },
};

const directory = (capabilities: ChatCapabilities | null): ChatDirectory => ({
  capabilities,
  connectable: [],
  conversations: new Map(),
  emoji: new Map(),
  historyDays: 90,
  me: null,
  members: new Map(),
  now: new Date(0),
  orgs: [],
  ownAppId: null,
  plan: null,
  provider: null,
  sendingPaused: false,
  withFiles: false,
  workspaceId: null,
  workspaceName: null,
});

const render = (capabilities: ChatCapabilities | null, error: unknown) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ChatDirectoryContext value={directory(capabilities)}>
        <OperationFailure
          error={error}
          onConfirmed={() => undefined}
          title="Couldn't save"
        />
      </ChatDirectoryContext>
    </QueryClientProvider>
  );

test("a server failure names Slack for a Slack workspace", () => {
  const html = render(SLACK, new ApiError("/test", 503));
  expect(html).toContain("Couldn&#x27;t save");
  expect(html).toContain("Slack didn&#x27;t respond");
});

test("a workspace without a link-out still names Slack", () => {
  const sandbox = { ...SLACK, linkOut: null };
  expect(render(sandbox, new ApiError("/test", 503))).toContain(
    "Slack didn&#x27;t respond"
  );
  expect(render(null, new ApiError("/test", 503))).toContain(
    "Slack didn&#x27;t respond"
  );
});

test("a client failure keeps the generic reason", () => {
  expect(render(SLACK, new ApiError("/test", 400))).toContain(
    "Something went wrong"
  );
});
