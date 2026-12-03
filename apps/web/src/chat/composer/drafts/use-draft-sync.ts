import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type {
  ChatDraft,
  DraftKey,
  DraftsPage,
} from "@avazal/schema/chat/messages/saved";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import {
  type AttachmentStore,
  clearAttachments,
  draftAttachments,
} from "@/chat/composer/attachments/attachment-store";
import {
  DRAFT_SAVE_DELAY_MS,
  type DraftBody,
  decideDraft,
  draftFor,
  isBlankDraft,
  reconcileRemote,
  withDraft,
  withoutDraft,
} from "@/chat/composer/drafts/draft-sync";
import {
  type DraftStore,
  writeDraft,
} from "@/chat/composer/drafts/draft-writes";
import { writeSlackDraft } from "@/chat/composer/drafts/slack-draft";
import {
  uploadedAttachment,
  uploadedFiles,
  uploadsInFlight,
} from "@/chat/composer/editor/composer-state";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { draftsQuery } from "@/chat/saved/saved-queries";

const IGNORE = () => undefined;
const BLANK: RichText = { blocks: [] };
const composers = new WeakMap<AttachmentStore, number>();

const held = (store: AttachmentStore, by: number) =>
  composers.set(store, (composers.get(store) ?? 0) + by);

const bodyOf = (draft: ChatDraft): DraftBody => ({
  content: draft.content,
  files: draft.files,
});

const restoreFiles = (store: AttachmentStore, draft: DraftBody) =>
  store.set((current) =>
    current.length === 0 && draft.files.length > 0
      ? draft.files.map(uploadedAttachment)
      : current
  );

const restoreRemoteDraft = (
  attachments: AttachmentStore,
  restoring: RefObject<boolean>,
  restore: RefObject<(content: RichText) => void>,
  body: DraftBody | null
) => {
  restoring.current = true;
  try {
    restore.current(body?.content ?? BLANK);
    if (body === null) {
      clearAttachments(attachments);
    } else {
      restoreFiles(attachments, body);
    }
  } finally {
    restoring.current = false;
  }
};

const whenSettled = (store: AttachmentStore, settled: () => void) => {
  if (uploadsInFlight(store.get()) === 0) {
    return;
  }
  const stop = store.subscribe(() => {
    if (uploadsInFlight(store.get()) === 0) {
      stop();
      settled();
    }
  });
};

export function useDraftSync(
  conversation: Conversation,
  threadRootId: ExternalId | null,
  restore: RefObject<(content: RichText) => void>
) {
  const backend = useSavedBackend();
  const session = useSlackSession();
  const queryClient = useQueryClient();
  const options = draftsQuery(conversation.workspaceId, backend);
  const drafts = useQuery(options);
  const key: DraftKey = { conversationId: conversation.id, threadRootId };
  const attachments = draftAttachments(key);
  const [initial] = useState(() =>
    draftFor(queryClient.getQueryData(options.queryKey), key)
  );
  const [initialBody] = useState(() =>
    initial === undefined ? null : bodyOf(initial)
  );
  const saved = useRef<DraftBody | null>(initialBody);
  useLayoutEffect(() => {
    if (initialBody !== null) {
      restoreFiles(attachments, initialBody);
    }
  }, [attachments, initialBody]);
  const latest = useRef<RichText | null>(null);
  const edited = useRef(false);
  const restoring = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<(keepalive: boolean) => void>(IGNORE);

  const current = (): DraftBody => ({
    content: latest.current ?? saved.current?.content ?? BLANK,
    files: uploadedFiles(attachments.get()),
  });

  const later = () => {
    if (restoring.current) {
      return;
    }
    edited.current = true;
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    if (attachments.get().length === 0 && isBlankDraft(current())) {
      flushRef.current(false);
      return;
    }
    timer.current = setTimeout(
      () => flushRef.current(false),
      DRAFT_SAVE_DELAY_MS
    );
  };

  const flush = (keepalive: boolean) => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!edited.current) {
      return;
    }
    const decision = decideDraft(saved.current, current());
    const patch = (
      update: (page: DraftsPage | undefined) => DraftsPage | undefined
    ) => {
      queryClient.cancelQueries({ queryKey: options.queryKey }).catch(IGNORE);
      queryClient.setQueryData(options.queryKey, update);
    };
    if (decision.kind === "skip") {
      return;
    }
    const store: DraftStore = {
      cache: (draft) =>
        patch((page) => withDraft(page ?? { drafts: [] }, draft)),
      remove: () => backend.deleteDraft(key, { keepalive }),
      save: (body, source) =>
        backend.saveDraft({ ...key, ...body, source }, { keepalive }),
      writeSlack: (content) =>
        writeSlackDraft(session, conversation, key, content),
    };
    if (decision.kind === "delete") {
      saved.current = null;
      patch((page) => (page === undefined ? page : withoutDraft(page, key)));
      writeDraft(key, null, store);
      return;
    }
    saved.current = decision.body;
    writeDraft(key, decision.body, store);
  };
  const laterRef = useRef(later);
  useLayoutEffect(() => {
    flushRef.current = flush;
    laterRef.current = later;
  });

  const remote = draftFor(drafts.data, key);
  const fetched = drafts.isFetchedAfterMount;
  useEffect(() => {
    if (edited.current) {
      return;
    }
    const change = reconcileRemote(
      saved.current,
      remote && bodyOf(remote),
      fetched
    );
    if (change.kind === "keep") {
      return;
    }
    saved.current = change.body;
    restoreRemoteDraft(attachments, restoring, restore, change.body);
  }, [attachments, fetched, remote, restore]);

  useEffect(() => {
    held(attachments, 1);
    const stop = attachments.subscribe(() => laterRef.current());
    const onHide = () => flushRef.current(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      held(attachments, -1);
      stop();
      window.removeEventListener("pagehide", onHide);
      flushRef.current(true);
      whenSettled(attachments, () => {
        if ((composers.get(attachments) ?? 0) === 0) {
          flushRef.current(false);
        }
      });
    };
  }, [attachments]);

  return {
    attachments,
    initial: initial?.content ?? null,
    changed: (content: RichText) => {
      if (restoring.current) {
        return;
      }
      latest.current = content;
      later();
    },
    flush: () => flush(false),
  };
}
