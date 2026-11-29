import type { RunAccess } from "@avazal/schema/agents/connections/access";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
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

interface SceneRoute {
  readonly access: RunAccess;
  readonly beats: readonly Beat[];
  readonly harness: HarnessId;
}

const keyed = (beats: readonly Beat[]): SceneRoute => ({
  access: "key",
  beats,
  harness: "devin",
});

const RUN_SCENES = {
  working: keyed(STREAM_BEATS),
  "needs-you": keyed(INVITE_BEATS),
  review: keyed(REVIEW_BEATS),
  done: keyed(DONE_BEATS),
  failed: keyed(FAILED_BEATS),
  link: { access: "routine", beats: [], harness: "claude" },
} as const satisfies Readonly<Record<string, SceneRoute>>;

export type RunScene = keyof typeof RUN_SCENES;

export const isRunScene = (value: unknown): value is RunScene =>
  typeof value === "string" && Object.hasOwn(RUN_SCENES, value);

const STARTED_MINUTES_AGO = 4;

export const sceneRun = (scene: RunScene, root: ChatMessage) =>
  fixtureRun(
    `chat_${scene}`,
    RUN_SCENES[scene].harness,
    plainText(root.content).split("\n")[0] ?? "Run",
    "acme/web",
    STARTED_MINUTES_AGO,
    RUN_SCENES[scene].beats,
    {
      _tag: "ChatThread",
      conversationId: root.conversationId,
      threadRootId: root.id,
      messageId: root.id,
      label: "Thread",
    },
    RUN_SCENES[scene].access
  );
