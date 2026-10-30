import type { Document } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { PauseCircleIcon } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { resolveDocumentDraft } from "@/documents/document-sync-api";
import { documentQuery, documentsQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function DocumentConflict({
  document,
  markdown,
  onResolved,
  saved,
}: {
  readonly document: Document;
  readonly markdown: string;
  readonly saved: boolean;
  readonly onResolved: (document: Document, expectedMarkdown: string) => void;
}) {
  const client = useQueryClient();
  const resolve = useMutation({
    meta: INLINE_ERRORS,
    scope: { id: `document:${document.node.id}` },
    mutationFn: ({
      version,
      expectedMarkdown,
    }: {
      version: "slack" | "mine";
      expectedMarkdown: string;
    }) => {
      if (!(saved && document.draft && document.node.revisionId)) {
        throw new Error("Save your edits before choosing a version.");
      }
      return resolveDocumentDraft({
        id: document.node.id,
        baseRevisionId: document.node.revisionId,
        expectedGeneration: document.draft.generation,
        markdown: version === "mine" ? expectedMarkdown : document.markdown,
      });
    },
    onSuccess: (result, variables) => {
      client.setQueryData(documentQuery(result.node.id).queryKey, result);
      client.invalidateQueries({ queryKey: documentsQuery().queryKey });
      onResolved(result, variables.expectedMarkdown);
    },
  });
  if (
    !(document.source && document.draft) ||
    document.draft.baseRevisionId === document.node.revisionId
  ) {
    return null;
  }
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  aria-label="Sync paused"
                  className="text-ink-secondary"
                  size="icon-xs"
                  variant="quiet"
                />
              }
            />
          }
        >
          <PauseCircleIcon aria-hidden="true" className="size-4" />
        </TooltipTrigger>
        <TooltipContent>Sync paused · edited in two places</TooltipContent>
      </Tooltip>
      <PopoverContent className="w-72 p-3">
        <p className="font-medium text-ink text-sm">Edited in two places</p>
        <p className="mt-1 text-ink-muted text-xs leading-5">
          Choose which version to sync. Your current edits stay here until you
          choose.
        </p>
        <div className="mt-3 flex gap-2">
          <Button
            disabled={!saved || resolve.isPending}
            onClick={() =>
              resolve.mutate({ version: "slack", expectedMarkdown: markdown })
            }
            size="compact-sm"
            variant="soft"
          >
            Use Slack version
          </Button>
          <Button
            disabled={!saved || resolve.isPending || !document.source.canWrite}
            onClick={() =>
              resolve.mutate({ version: "mine", expectedMarkdown: markdown })
            }
            size="compact-sm"
            variant="soft"
          >
            Use my version
          </Button>
        </div>
        {resolve.isError ? (
          <p className="mt-2 text-destructive text-xs" role="alert">
            The document changed again. Your edits are safe. Close and try
            again.
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
