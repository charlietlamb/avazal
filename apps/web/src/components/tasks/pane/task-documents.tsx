import type { DocumentId } from "@avazal/schema/documents/documents";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDocument } from "@avazal/schema/tasks/work-documents";
import { Button } from "@avazal/ui/components/buttons/button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { FileTextIcon, XIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { TaskDocumentPicker } from "@/components/tasks/pane/task-document-picker";
import { useTasks } from "@/components/tasks/tasks-context";
import { documentsQuery } from "@/documents/api/documents-queries";
import { fileTrail } from "@/documents/files/file-tree";
import { INLINE_ERRORS } from "@/errors/error-policy";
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

export function TaskDocuments({ id }: { readonly id: WorkItemId }) {
  const { conversation } = useTasks();
  const [expanded, setExpanded] = useState(false);
  const client = useQueryClient();
  const options = workDetailQuery(id, conversation.id);
  const links = useQuery({ ...options, select: (item) => item.documents });
  const visible = links.isError ? [] : (links.data ?? []);
  const library = useQuery({
    ...documentsQuery(),
    enabled: visible.some((entry) => entry._tag === "Readable"),
  });
  const refresh = (documentId: DocumentId) =>
    Promise.all([
      client.invalidateQueries({ queryKey: options.queryKey }),
      client.invalidateQueries({
        queryKey: documentWorkItemsQuery(documentId).queryKey,
      }),
    ]);
  const add = useMutation({
    mutationFn: async (target: LinkTarget) => {
      const documentId =
        "id" in target
          ? target.id
          : await resolveDocumentLink(client, target.url);
      const link = await linkWorkDocument(id, conversation.id, documentId);
      await refresh(documentId);
      return link;
    },
    meta: INLINE_ERRORS,
  });
  const remove = useMutation({
    mutationFn: (documentId: DocumentId) =>
      unlinkWorkDocument(id, conversation.id, documentId),
    onSuccess: (_, documentId) => refresh(documentId),
    meta: INLINE_ERRORS,
  });
  return (
    <section aria-label="Documents" className="shrink-0 px-5 pb-3">
      <div className="flex min-h-10 items-center justify-between border-subtle border-t">
        <h3 className="font-medium text-ink-muted text-xs">Documents</h3>
        <TaskDocumentPicker
          busy={add.isPending}
          failed={add.isError}
          linked={new Set(visible.map(documentIdOf))}
          onDocument={(documentId) => add.mutateAsync({ id: documentId })}
          onUrl={(url) => add.mutateAsync({ url })}
        />
      </div>
      {links.isError && (
        <p className="text-ink-muted text-xs" role="status">
          Couldn’t load linked documents.
        </p>
      )}
      {remove.isError && (
        <p className="text-ink-muted text-xs" role="alert">
          Couldn’t remove this link.
        </p>
      )}
      <ul>
        {(expanded ? visible : visible.slice(0, 3)).map((entry) =>
          entry._tag === "Restricted" ? (
            <li
              className="flex min-h-8 items-center gap-2 text-ink-muted text-label"
              key={entry.documentId}
            >
              <FileTextIcon /> Restricted document
            </li>
          ) : (
            <li className="flex min-h-8 items-center gap-2" key={entry.node.id}>
              <FileTextIcon className="size-4 shrink-0 text-ink-muted" />
              <Link
                className="min-w-0 flex-1 truncate text-ink-body text-label hover:underline"
                search={{ document: entry.node.id }}
                to="/files"
              >
                {entry.node.name}
              </Link>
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
                disabled={remove.isPending}
                onClick={() => remove.mutate(entry.node.id)}
              >
                <XIcon />
              </IconButton>
            </li>
          )
        )}
      </ul>
      {visible.length > 3 && (
        <Button
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          size="sm"
          variant="quiet"
        >
          {expanded ? "Show less" : "Show more"}
        </Button>
      )}
    </section>
  );
}
