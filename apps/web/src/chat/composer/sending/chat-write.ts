import type { StartRunDraft as RunDraft } from "@avazal/schema/agents/run-selection";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TypingRequest } from "@avazal/schema/chat/api/realtime";
import type {
  RecordSentRequest,
  ScheduledMessage,
} from "@avazal/schema/chat/api/write";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { UploadedFile } from "@avazal/schema/chat/messages/uploaded-file";
import { createContext, use, useSyncExternalStore } from "react";
import { startRun } from "@/agents/agents-api";
import {
  cancelScheduled,
  fetchScheduled,
  recordSentMessage,
  type ScheduleBody,
  type SendBody,
  scheduleMessage,
  sendMessage,
  type UploadOptions,
  uploadFile,
} from "@/chat/api/chat-write-api";
import { sendTyping } from "@/chat/api/realtime-api";
import type {
  ComposerAttachment,
  ComposerState,
} from "@/chat/composer/editor/composer-state";
import { createOutbox, type Outbox } from "@/chat/composer/outbox/outbox";

export interface ComposerBackend {
  readonly now: () => Date;
  readonly recordSent: (
    conversationId: ConversationId,
    body: RecordSentRequest
  ) => Promise<ChatMessage>;
  readonly schedule: (
    conversationId: ConversationId,
    body: ScheduleBody
  ) => Promise<ScheduledMessage>;
  readonly scheduled: (
    workspaceId: ChatWorkspaceId
  ) => Promise<readonly ScheduledMessage[]>;
  readonly send: (
    conversationId: ConversationId,
    body: SendBody
  ) => Promise<ChatMessage>;
  readonly startRun: (draft: RunDraft) => Promise<RunView>;
  readonly typing: (body: TypingRequest) => Promise<void>;
  readonly unschedule: (
    conversationId: ConversationId,
    scheduledId: ExternalId
  ) => Promise<void>;
  readonly upload: (
    workspaceId: ChatWorkspaceId,
    file: Blob,
    name: string,
    options: UploadOptions
  ) => Promise<UploadedFile>;
}

export interface ComposerSeed {
  readonly content: RichText | null;
  readonly picking: boolean;
  readonly state: Partial<Omit<ComposerState, "mode">> & {
    readonly attachments?: readonly ComposerAttachment[];
  };
  readonly target: "stream" | "thread";
}

export interface ChatWrite {
  readonly backend: ComposerBackend;
  readonly outbox: Outbox;
  readonly seed: ComposerSeed | null;
}

const API_BACKEND: ComposerBackend = {
  now: () => new Date(),
  recordSent: recordSentMessage,
  schedule: scheduleMessage,
  scheduled: fetchScheduled,
  send: sendMessage,
  startRun,
  typing: sendTyping,
  unschedule: cancelScheduled,
  upload: uploadFile,
};

export const ChatWriteContext = createContext<ChatWrite>({
  backend: API_BACKEND,
  outbox: createOutbox(),
  seed: null,
});

export const useChatWrite = () => use(ChatWriteContext);

export const useOutboxEntries = () => {
  const { outbox } = useChatWrite();
  return useSyncExternalStore(outbox.subscribe, outbox.entries, outbox.entries);
};
