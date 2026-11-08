import { expect, test } from "bun:test";
import type { ChatCapabilities } from "@avazal/schema/chat/chat";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { MessageActions } from "@/chat/messages/message-mutations";
import { EMPTY_MESSAGE_UI } from "@/chat/messages/message-ui-store";
import { MessageActionsProvider } from "@/components/chat/message/message-actions-context";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { ChatSourceMark } from "@/components/chat/sources/chat-source-mark";
import { ThreadSourceMark } from "@/components/chat/threads/thread-source-mark";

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

const directory = (capabilities: ChatCapabilities): ChatDirectory => ({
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
  provider: "slack",
  sendingPaused: false,
  withFiles: false,
  workspaceId: null,
  workspaceName: null,
});

const unused = () => Promise.resolve();

const ACTIONS: MessageActions = {
  copyLink: unused,
  copyText: unused,
  edit: unused,
  forward: unused,
  markRead: () => Promise.resolve(true),
  markUnread: unused,
  openInProvider: unused,
  pin: unused,
  react: unused,
  remove: unused,
  runAction: unused,
};

const root: ChatMessage = {
  conversationId: ConversationId.make("chcv_marks"),
  id: ExternalId.make("1800000000.000100"),
  sentAt: new Date(1_800_000_000_000),
  author: { _tag: "Member", memberId: ExternalId.make("U0BOB") },
  kind: "message",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
};

const render = (node: ReactNode, capabilities = SLACK) =>
  renderToStaticMarkup(
    <ChatDirectoryContext value={directory(capabilities)}>
      <MessageActionsProvider actions={ACTIONS} initial={EMPTY_MESSAGE_UI}>
        {node}
      </MessageActionsProvider>
    </ChatDirectoryContext>
  );

test("the conversation mark names the service, with the conversation when given", () => {
  expect(render(<ChatSourceMark to="workspace" />)).toContain(
    'aria-label="Open Slack"'
  );
  expect(render(<ChatSourceMark name="#general" to="workspace" />)).toContain(
    'aria-label="Open #general in Slack"'
  );
});

test("the thread mark opens the thread in the service", () => {
  expect(render(<ThreadSourceMark root={root} />)).toContain(
    'aria-label="Open thread in Slack"'
  );
});

test("no mark renders without a link-out", () => {
  const sandbox = { ...SLACK, linkOut: null };
  expect(render(<ChatSourceMark to="workspace" />, sandbox)).toBe("");
  expect(render(<ThreadSourceMark root={root} />, sandbox)).toBe("");
});
