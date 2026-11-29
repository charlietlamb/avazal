import type { TrackingView } from "@avazal/schema/assistant/tracking";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { DraftsPage } from "@avazal/schema/chat/messages/saved";
import { useQuery } from "@tanstack/react-query";
import { draftFor } from "@/chat/composer/drafts/draft-sync";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { draftsQuery } from "@/chat/saved/saved-queries";
import {
  draftWaiting,
  trackingPill,
} from "@/components/chat/message/ambient/tracking-pill-state";
import { trackingQuery } from "@/components/chat/message/ambient/tracking-queries";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

type Ask = Pick<ChatMessage, "conversationId" | "id" | "thread">;

const ownDraftIn = (page: DraftsPage, ask: Ask) => {
  const draft = draftFor(page, {
    conversationId: ask.conversationId,
    threadRootId: ask.thread?.rootId ?? ask.id,
  });
  return draft !== undefined && draft.source !== "assistant";
};

export const useTrackingRow = (ask: Pick<Ask, "conversationId" | "id">) => {
  const assistant =
    useQuery({ ...workspaceFeaturesQuery, select: (on) => on.assistant })
      .data === true;
  return (
    useQuery({
      ...trackingQuery(ask.conversationId, assistant),
      select: (rows): TrackingView | null =>
        rows.find(({ ref }) => ref.id === ask.id) ?? null,
    }).data ?? null
  );
};

export const useTrackingPill = (
  ask: Ask,
  workspaceId: ChatWorkspaceId | null
) => {
  const backend = useSavedBackend();
  const row = useTrackingRow(ask);
  const ownDraft =
    useQuery({
      ...draftsQuery(workspaceId, backend),
      enabled: row !== null && draftWaiting(row, true),
      select: (page) => ownDraftIn(page, ask),
    }).data === true;
  return row === null ? null : trackingPill(row, ownDraft);
};
