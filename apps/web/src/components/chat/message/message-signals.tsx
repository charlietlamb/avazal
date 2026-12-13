import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { DraftsPage } from "@avazal/schema/chat/messages/saved";
import { useQuery } from "@tanstack/react-query";
import { createContext, type ReactNode, use } from "react";
import { runsQuery } from "@/agents/agents-queries";
import { chatRuns } from "@/agents/chat-runs";
import { draftFor } from "@/chat/composer/drafts/draft-sync";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { draftsQuery } from "@/chat/saved/saved-queries";
import {
  draftWaiting,
  trackingPill,
} from "@/components/chat/message/ambient/tracking-pill-state";
import { trackingQuery } from "@/components/chat/message/ambient/tracking-queries";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

type MessageKey = Pick<ChatMessage, "conversationId" | "id">;
type Ask = MessageKey & Pick<ChatMessage, "thread">;

interface MessageSignals {
  readonly drafts: DraftsPage | undefined;
  readonly runs: ReturnType<typeof chatRuns> | undefined;
  readonly tracking: ReadonlyMap<string, TrackingView>;
}

const NO_RUNS: readonly RunView[] = [];
const NONE: ReadonlyMap<string, TrackingView> = new Map();

const trackingByMessage = (rows: readonly TrackingView[]) => {
  const byMessage = new Map<string, TrackingView>();
  for (const row of rows) {
    byMessage.set(row.ref.id, row);
  }
  for (const row of byMessage.values()) {
    if (draftWaiting(row, true)) {
      return { byMessage, waiting: true };
    }
  }
  return { byMessage, waiting: false };
};

const assistantOn = (features: { readonly assistant: boolean }) =>
  features.assistant;

const MessageSignalsContext = createContext<MessageSignals>({
  drafts: undefined,
  runs: undefined,
  tracking: NONE,
});

export function MessageSignalsProvider({
  children,
  conversation,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
}) {
  const backend = useSavedBackend();
  const assistant =
    useQuery({ ...workspaceFeaturesQuery, select: assistantOn }).data === true;
  const tracking = useQuery({
    ...trackingQuery(conversation.id, assistant),
    select: trackingByMessage,
  }).data;
  const runs = useQuery({ ...runsQuery(), select: chatRuns }).data;
  const drafts = useQuery({
    ...draftsQuery(conversation.workspaceId, backend),
    enabled: tracking?.waiting ?? false,
  }).data;
  return (
    <MessageSignalsContext
      value={{
        drafts,
        runs,
        tracking: tracking?.byMessage ?? NONE,
      }}
    >
      {children}
    </MessageSignalsContext>
  );
}

export const useMessageRuns = (message: MessageKey) =>
  use(MessageSignalsContext)
    .runs?.get(message.conversationId)
    ?.messages.get(message.id) ?? NO_RUNS;

export const useTriggerRuns = (message: MessageKey) =>
  use(MessageSignalsContext)
    .runs?.get(message.conversationId)
    ?.triggers.get(message.id) ?? NO_RUNS;

export const useTrackingRow = (message: MessageKey) =>
  use(MessageSignalsContext).tracking.get(message.id) ?? null;

export const useTrackingPill = (ask: Ask) => {
  const { drafts } = use(MessageSignalsContext);
  const row = useTrackingRow(ask);
  if (row === null) {
    return null;
  }
  const draft =
    drafts === undefined
      ? undefined
      : draftFor(drafts, {
          conversationId: ask.conversationId,
          threadRootId: ask.thread?.rootId ?? ask.id,
        });
  return trackingPill(row, draft !== undefined && draft.source !== "assistant");
};
