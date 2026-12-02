import type { DocumentId } from "@avazal/schema/documents/documents";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDocument } from "@avazal/schema/tasks/work-documents";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  FileTextIcon,
  LockSimpleIcon,
  PlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  PANE_NOTE,
  PaneAction,
  PaneSection,
} from "@/components/tasks/pane/pane-section";
import { TaskDocumentPicker } from "@/components/tasks/pane/task-document-picker";
import { TaskDocumentLink } from "@/components/tasks/task-document-link";
import { useTasks } from "@/components/tasks/tasks-context";
import { documentsQuery } from "@/documents/api/documents-queries";
import { fileTrail } from "@/documents/files/file-tree";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { useReadRecovery } from "@/lib/network/use-read-recovery";
import { workDetailQuery } from "@/tasks/api/work-detail";
import {
  documentWorkItemsQuery,
  linkWorkDocument,
  resolveDocumentLink,
  unlinkWorkDocument,
} from "@/tasks/api/work-documents";

const documentIdOf = (entry: WorkDocument) =>
  entry._tag === "Readable" ? entry.node.id : entry.documentId;

type LinkTarget = { readonly id: DocumentId } | { readonly url: string };

const SHOWN = 3;

export function TaskDocuments({ id }: { readonly id: WorkItemId }) {
  const { conversation } = useTasks("conversation");
  const [expanded, setExpanded] = useState(false);
  const client = useQueryClient();
  const options = workDetailQuery(id, conversation.id);
  const links = useQuery({ ...options, select: (item) => item.documents });
  const recovery = useReadRecovery(links, options.queryKey);
  const readable = links.isSuccess && !recovery.accessLost;
  const visible = recovery.accessLost ? [] : (links.data ?? []);
  const library = useQuery(documentsQuery());
  const libraryRecovery = useReadRecovery(library, documentsQuery().queryKey);
  const refresh = (documentId: DocumentId) => {
    if (client.getQueryState(options.queryKey)?.status === "error") {
      return;
    }
    return Promise.all([
      client.invalidateQueries({ queryKey: options.queryKey }),
      client.invalidateQueries({
        queryKey: documentWorkItemsQuery(documentId).queryKey,
      }),
    ]);
  };
  const add = useMutation({
    mutationFn: async (target: LinkTarget) => {
      if (client.getQueryState(options.queryKey)?.status !== "success") {
        throw new Error("Reload linked documents before making changes.");
      }
      const documentId =
        "id" in target
          ? target.id
          : await resolveDocumentLink(client, target.url);
      if (client.getQueryState(options.queryKey)?.status !== "success") {
        throw new Error("Reload linked documents before making changes.");
      }
      const link = await linkWorkDocument(id, conversation.id, documentId);
      await refresh(documentId);
      return link;
    },
    meta: INLINE_ERRORS,
  });
  const remove = useMutation({
    mutationFn: (documentId: DocumentId) => {
      if (client.getQueryState(options.queryKey)?.status !== "success") {
        throw new Error("Reload linked documents before making changes.");
      }
      return unlinkWorkDocument(id, conversation.id, documentId);
    },
    onSuccess: (_, documentId) => refresh(documentId),
    meta: INLINE_ERRORS,
  });
  const empty = !(
    links.isError ||
    library.isError ||
    remove.isError ||
    visible.length > 0
  );
  let action = (
    <PaneAction disabled>
      <PlusIcon />
      Link document
    </PaneAction>
  );
  if (links.isError) {
    action = (
      <PaneAction disabled={recovery.retryDisabled} onClick={recovery.retry}>
        {recovery.retryLabel}
      </PaneAction>
    );
  } else if (readable) {
    action = (
      <TaskDocumentPicker
        busy={add.isPending}
        failed={add.isError}
        linked={new Set(visible.map(documentIdOf))}
        onDocument={(documentId) => add.mutate({ id: documentId })}
        onUrl={(url) => add.mutateAsync({ url })}
      />
    );
  }
  return (
    <PaneSection
      action={action}
      count={visible.length === 0 ? null : visible.length}
      label="Documents"
    >
      {empty ? undefined : (
        <>
          {links.isError && (
            <p className={PANE_NOTE} role="status">
              Couldn’t load linked documents.
            </p>
          )}
          {library.isError && !recovery.accessLost && (
            <div className="flex items-center gap-2">
              <p className={PANE_NOTE} role="status">
                Couldn’t load document locations.
              </p>
              <PaneAction
                disabled={libraryRecovery.retryDisabled}
                onClick={libraryRecovery.retry}
              >
                {libraryRecovery.retryLabel}
              </PaneAction>
            </div>
          )}
          {remove.isError && (
            <p className={PANE_NOTE} role="alert">
              Couldn’t remove this link.
            </p>
          )}
          <ul>
            {(expanded ? visible : visible.slice(0, SHOWN)).map((entry) =>
              entry._tag === "Restricted" ? (
                <li
                  className="flex min-h-8 items-center gap-2 text-ink-muted text-label"
                  key={entry.documentId}
                >
                  <LockSimpleIcon className="size-4 shrink-0" />
                  Restricted document
                </li>
              ) : (
                <li
                  className="group/doc flex min-h-8 items-center gap-2"
                  key={entry.node.id}
                >
                  <FileTextIcon className="size-4 shrink-0 text-ink-muted" />
                  <TaskDocumentLink
                    className="min-w-0 flex-1 truncate text-ink-body text-label transition-colors hover:text-ink"
                    id={entry.node.id}
                  >
                    {entry.node.name}
                  </TaskDocumentLink>
                  {!library.isError && (
                    <span className="max-w-28 truncate text-ink-muted text-xs">
                      {fileTrail(library.data ?? [], entry.node.id)
                        .slice(0, -1)
                        .map(({ name }) => name)
                        .join(" / ")}
                    </span>
                  )}
                  <IconButton
                    aria-label={`Remove link to ${entry.node.name}`}
                    className="opacity-0 focus-visible:opacity-100 group-hover/doc:opacity-100"
                    disabled={!readable || remove.isPending}
                    onClick={() => remove.mutate(entry.node.id)}
                  >
                    <XIcon />
                  </IconButton>
                </li>
              )
            )}
          </ul>
          {visible.length > SHOWN && (
            <PaneAction
              aria-expanded={expanded}
              className="-ml-2 self-start"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show less" : `Show ${visible.length - SHOWN} more`}
            </PaneAction>
          )}
        </>
      )}
    </PaneSection>
  );
}
