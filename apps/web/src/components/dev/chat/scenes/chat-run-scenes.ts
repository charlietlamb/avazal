import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import {
  type Beat,
  DONE_BEATS,
  FAILED_BEATS,
  INVITE_BEATS,
  REVIEW_BEATS,
  STREAM_BEATS,
} from "@/components/dev/agents/agent-beats";
import { fixtureRun } from "@/components/dev/agents/agent-fixtures";

const RUN_BEATS = {
  working: STREAM_BEATS,
  "needs-you": INVITE_BEATS,
  review: REVIEW_BEATS,
  done: DONE_BEATS,
  failed: FAILED_BEATS,
} as const satisfies Readonly<Record<string, readonly Beat[]>>;

export type RunScene = keyof typeof RUN_BEATS;

export const isRunScene = (value: unknown): value is RunScene =>
  typeof value === "string" && Object.hasOwn(RUN_BEATS, value);

const STARTED_MINUTES_AGO = 4;

export const sceneRun = (scene: RunScene, root: ChatMessage) =>
  fixtureRun(
    `chat_${scene}`,
    "devin",
    plainText(root.content).split("\n")[0] ?? "Run",
    "acme/web",
    STARTED_MINUTES_AGO,
    RUN_BEATS[scene],
    {
      _tag: "ChatThread",
      conversationId: root.conversationId,
      threadRootId: root.id,
      messageId: root.id,
      label: "Thread",
    }
  );
