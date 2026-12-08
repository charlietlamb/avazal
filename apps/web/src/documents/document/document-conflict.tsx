import type { Document } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFailure } from "@avazal/ui/components/dialog-frame/dialog-failure";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { PauseIcon } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { resolveDocumentDraft } from "@/documents/api/document-sync-api";
import { DocumentWriteBlocked } from "@/documents/api/document-write-blocked";
import {
  documentQuery,
  documentsQuery,
} from "@/documents/api/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function DocumentConflict({
  document,
  markdown,
  onResolved,
  paused,
  saved,
}: {
  readonly document: Document;
  readonly paused: boolean;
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
        throw new DocumentWriteBlocked("DraftNotSaved");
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
  if (!(paused && document.source && document.draft)) {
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
                  className="gap-0.5 px-0 font-normal text-ink-muted text-xs"
                  size="compact-sm"
                  variant="bare"
                />
              }
            />
          }
        >
          <span className="flex size-7 items-center justify-center text-icon [&_svg]:size-3.75">
            <PauseIcon aria-hidden="true" />
          </span>
          Sync paused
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
          <DialogFailure
            className="mt-3"
            reason="The document changed again. Your edits are safe. Close and try again."
            title="Couldn't choose a version"
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
