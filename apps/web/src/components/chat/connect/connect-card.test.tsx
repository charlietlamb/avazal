import { expect, test } from "bun:test";
import type { ChatProviderId } from "@avazal/schema/chat/ids";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConnectCard } from "@/components/chat/connect/connect-card";
import { ConnectWorkspaceTitle } from "@/components/chat/connect/connect-workspace-title";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";

const NO_WORKSPACE: ChatDirectory = {
  capabilities: null,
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
};

const render = (connectable: readonly ChatProviderId[], node: ReactNode) =>
  renderToStaticMarkup(
    <ChatDirectoryContext value={{ ...NO_WORKSPACE, connectable }}>
      {node}
    </ChatDirectoryContext>
  );

const CONNECT_BUTTON = /<button[^>]*>.*Connect (<!-- -->)?Slack/;

test("the connect card offers Slack only when the server can link it", () => {
  const available = render(["slack"], <ConnectCard />);
  expect(available).toContain("Connect Slack to read, reply and triage");
  expect(available).toMatch(CONNECT_BUTTON);

  const unavailable = render([], <ConnectCard />);
  expect(unavailable).toContain("isn&#x27;t switched on yet");
  expect(unavailable).not.toContain("<button");
});

test("the sidebar title drops its connect button when Slack can't be linked", () => {
  expect(render(["slack"], <ConnectWorkspaceTitle />)).toMatch(CONNECT_BUTTON);
  expect(render([], <ConnectWorkspaceTitle />)).toBe(
    '<span class="h-7"></span>'
  );
});
