import type { IncomingMessage } from "@avazal/chat/domain/changes";
import type { ScheduledSend } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Clock, Effect } from "effect";

const MICROS = 1_000_000;

export interface SandboxState {
  readonly files: ReadonlyMap<string, ChatFile>;
  readonly lastMicros: number;
  readonly scheduled: readonly ScheduledSend[];
}

export const sandboxNow = Effect.map(
  Clock.currentTimeMillis,
  (millis) => new Date(millis)
);

export const tsOf = (micros: number) =>
  ExternalId.make(
    `${Math.floor(micros / MICROS)}.${String(micros % MICROS).padStart(6, "0")}`
  );

export const sandboxMessage = (
  id: ExternalId,
  self: ExternalId,
  content: RichText,
  extra: Partial<IncomingMessage> = {}
): IncomingMessage => ({
  id,
  sentAt: new Date(Number(id) * 1000),
  author: { _tag: "Member", memberId: self },
  kind: "message",
  system: null,
  content,
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  fileIds: [],
  ...extra,
});
