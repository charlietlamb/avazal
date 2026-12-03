import { expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { act } from "react";
import { cursorAt } from "@/chat/messages/message-cache";
import type { MessageActions } from "@/chat/messages/message-mutations";
import { messagesThrough } from "@/chat/messages/message-order";
import { EMPTY_MESSAGE_UI } from "@/chat/messages/message-ui-store";
import {
  MessageActionsProvider,
  useMessageActions,
} from "@/components/chat/message/message-actions-context";
import { useAutoRead } from "@/components/chat/stream/reading/use-auto-read";
import { renderHook, withDom } from "@/testing/render-hook";

const conversationId = ConversationId.make("chcv_auto_read");
const threadRootId = ExternalId.make("1800000000.000100");

const reply: ChatMessage = {
  conversationId,
  id: ExternalId.make("1800000001.000100"),
  sentAt: new Date(1_800_000_001_000),
  author: { _tag: "Member", memberId: ExternalId.make("U0BOB") },
  kind: "message",
  system: null,
  content: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: "hi" }] }],
  },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
};

const unused = () => Promise.resolve();

const actionsWith = (markRead: MessageActions["markRead"]): MessageActions => ({
  copyLink: unused,
  copyText: unused,
  edit: unused,
  forward: unused,
  markRead,
  markUnread: unused,
  openInProvider: unused,
  pin: unused,
  react: unused,
  remove: unused,
  runAction: unused,
});

const open = <A,>(
  hook: () => A,
  markRead: MessageActions["markRead"],
  markUnread: MessageActions["markUnread"] = unused
) => {
  const actions = { ...actionsWith(markRead), markUnread };
  return renderHook(hook, (children) => (
    <MessageActionsProvider actions={actions} initial={EMPTY_MESSAGE_UI}>
      {children}
    </MessageActionsProvider>
  ));
};

const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 700)));

test("a thread read that fails is sent again when the thread reopens", () =>
  withDom(async (window) => {
    window.document.hasFocus = () => true;
    const outcomes = [false, true];
    const sent: string[] = [];
    for (let visit = 0; visit < 3; visit += 1) {
      const probe = await open(
        () =>
          useAutoRead({
            conversationId,
            cursor: null,
            enabled: true,
            messages: [reply],
            threadRootId,
          }),
        ({ messageId }) => {
          sent.push(messageId);
          return Promise.resolve(outcomes.shift() ?? true);
        }
      );
      try {
        await settle();
      } finally {
        await probe.unmount();
      }
    }
    expect(sent).toEqual([reply.id, reply.id]);
  }));

test("an attended channel auto-reads a newer same-millisecond Slack message", () =>
  withDom(async (window) => {
    window.document.hasFocus = () => true;
    const cursor = cursorAt(reply);
    const next = { ...reply, id: ExternalId.make("1800000001.000200") };
    const messages = [reply];
    const sent: string[] = [];
    const probe = await open(
      () =>
        useAutoRead({
          conversationId,
          cursor,
          enabled: true,
          messages,
          threadRootId: null,
        }),
      ({ messageId }) => {
        sent.push(messageId);
        return Promise.resolve(true);
      }
    );
    try {
      await settle();
      expect(sent).toEqual([]);
      messages.push(next);
      await probe.rerender();
      await settle();
      expect(sent).toEqual([next.id]);
    } finally {
      await probe.unmount();
    }
  }));

test("channel auto-read stops at the visible Slack ID even when an offscreen message shares its millisecond", () =>
  withDom(async (window) => {
    window.document.hasFocus = () => true;
    const next = { ...reply, id: ExternalId.make("1800000001.000200") };
    const sent: string[] = [];
    const probe = await open(
      () =>
        useAutoRead({
          conversationId,
          cursor: null,
          enabled: true,
          messages: messagesThrough([reply, next], reply),
          threadRootId: null,
        }),
      ({ messageId }) => {
        sent.push(messageId);
        return Promise.resolve(true);
      }
    );
    try {
      await settle();
      expect(sent).toEqual([reply.id]);
    } finally {
      await probe.unmount();
    }
  }));

test("Mark unread pauses the open thread and lets reopening read the same reply", () =>
  withDom(async (window) => {
    window.document.hasFocus = () => true;
    const rootId = ExternalId.make("1800000050.000100");
    const first = {
      ...reply,
      id: ExternalId.make("1800000051.000100"),
      thread: {
        rootId,
        replyCount: 0,
        replyMemberIds: [],
        latestReplyAt: null,
        broadcast: false,
        locked: false,
        following: true,
        rootPreview: null,
        replyApps: [],
      },
    };
    const second = { ...first, id: ExternalId.make("1800000051.000200") };
    const messages = [first];
    const sent: string[] = [];
    let shown = rootId;
    const probe = await open(
      () => {
        useAutoRead({
          conversationId,
          cursor: null,
          enabled: shown === rootId,
          messages,
          threadRootId: shown,
        });
        return useMessageActions()?.actions.markUnread;
      },
      ({ messageId }) => {
        sent.push(messageId);
        return Promise.resolve(true);
      },
      ({ id }) => {
        sent.push(`unread:${id}`);
      }
    );
    try {
      await settle();
      expect(sent).toEqual([first.id]);
      await act(() => probe.current()?.(first));
      messages.push(second);
      await probe.rerender();
      await settle();
      expect(sent).toEqual([first.id, `unread:${first.id}`]);
      messages.pop();
      shown = ExternalId.make("1800000052.000100");
      await probe.rerender();
      shown = rootId;
      await probe.rerender();
      await settle();
      expect(sent).toEqual([first.id, `unread:${first.id}`, first.id]);
    } finally {
      await probe.unmount();
    }
  }));
