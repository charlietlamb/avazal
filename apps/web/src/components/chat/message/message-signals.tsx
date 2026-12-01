import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { DraftsPage } from "@avazal/schema/chat/messages/saved";
import { useQuery } from "@tanstack/react-query";
import { createContext, type ReactNode, use } from "react";
import { runsQuery } from "@/agents/agents-queries";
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
  readonly runs: ReadonlyMap<string, readonly RunView[]>;
  readonly tracking: ReadonlyMap<string, TrackingView>;
}

const NO_RUNS: readonly RunView[] = [];
const NONE = new Map();

const keyOf = (conversationId: string, messageId: string) =>
  `${conversationId}:${messageId}`;

const runsByMessage = (runs: readonly RunView[]) => {
  const index = new Map<string, RunView[]>();
  for (const run of runs) {
    if (
      run.source._tag === "ChatThread" &&
      run.source.messageId !== undefined
    ) {
      const key = keyOf(run.source.conversationId, run.source.messageId);
      index.set(key, [...(index.get(key) ?? []), run]);
    }
  }
  return index;
};

const trackingByMessage = (rows: readonly TrackingView[]) =>
  new Map(rows.map((row) => [row.ref.id, row]));

const assistantOn = (features: { readonly assistant: boolean }) =>
  features.assistant;

const MessageSignalsContext = createContext<MessageSignals>({
  drafts: undefined,
  runs: NONE,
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
  const runs = useQuery({ ...runsQuery(), select: runsByMessage }).data;
  const waiting = [...(tracking?.values() ?? [])].some((row) =>
    draftWaiting(row, true)
  );
  const drafts = useQuery({
    ...draftsQuery(conversation.workspaceId, backend),
    enabled: waiting,
  }).data;
  return (
    <MessageSignalsContext
      value={{
        drafts,
        runs: runs ?? NONE,
        tracking: tracking ?? NONE,
      }}
    >
      {children}
    </MessageSignalsContext>
  );
}

const useRunsFrom = (message: MessageKey, byTrigger: boolean) =>
  (
    use(MessageSignalsContext).runs.get(
      keyOf(message.conversationId, message.id)
    ) ?? NO_RUNS
  ).filter(({ triggerId }) => (triggerId !== undefined) === byTrigger);

export const useMessageRuns = (message: MessageKey) =>
  useRunsFrom(message, false);

export const useTriggerRuns = (message: MessageKey) =>
  useRunsFrom(message, true);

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
