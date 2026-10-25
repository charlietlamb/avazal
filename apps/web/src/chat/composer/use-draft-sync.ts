import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import type { DraftKey, DraftsPage } from "@avazal/schema/chat-saved";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type RefObject, useEffect, useRef, useState } from "react";
import {
  DRAFT_SAVE_DELAY_MS,
  decideDraft,
  draftFor,
  withDraft,
  withoutDraft,
} from "@/chat/composer/draft-sync";
import { useSavedBackend } from "@/chat/saved-backend";
import { draftsQuery } from "@/chat/saved-queries";

const IGNORE = () => undefined;

export function useDraftSync(
  conversation: Conversation,
  threadRootId: ExternalId | null,
  restore: RefObject<(content: RichText) => void>
) {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  const options = draftsQuery(conversation.workspaceId, backend);
  const drafts = useQuery(options);
  const key: DraftKey = { conversationId: conversation.id, threadRootId };
  const [initial] = useState(
    () => draftFor(queryClient.getQueryData(options.queryKey), key)?.content
  );
  const saved = useRef<RichText | null>(initial ?? null);
  const latest = useRef<RichText | null>(null);
  const touched = useRef(initial !== undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<(keepalive: boolean) => void>(IGNORE);

  const flush = (keepalive: boolean) => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const current = latest.current;
    if (current === null) {
      return;
    }
    const decision = decideDraft(saved.current, current);
    const patch = (
      update: (page: DraftsPage | undefined) => DraftsPage | undefined
    ) => queryClient.setQueryData(options.queryKey, update);
    if (decision.kind === "save") {
      saved.current = decision.content;
      backend
        .saveDraft({ ...key, content: decision.content }, { keepalive })
        .then(
          (draft) => patch((page) => withDraft(page ?? { drafts: [] }, draft)),
          IGNORE
        );
    }
    if (decision.kind === "delete") {
      saved.current = null;
      patch((page) => (page === undefined ? page : withoutDraft(page, key)));
      backend.deleteDraft(key, { keepalive }).catch(IGNORE);
    }
  };
  flushRef.current = flush;

  const remote = draftFor(drafts.data, key)?.content;
  useEffect(() => {
    if (remote === undefined || touched.current) {
      return;
    }
    touched.current = true;
    saved.current = remote;
    restore.current(remote);
  }, [remote, restore]);

  useEffect(() => {
    const onHide = () => flushRef.current(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      flushRef.current(true);
    };
  }, []);

  return {
    initial: initial ?? null,
    changed: (content: RichText) => {
      touched.current = true;
      latest.current = content;
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(() => flush(false), DRAFT_SAVE_DELAY_MS);
    },
    flush: () => flush(false),
  };
}
