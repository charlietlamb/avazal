import type { Document } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { CopyButton } from "@avazal/ui/components/copy-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowSquareOutIcon, DotsThreeIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTabActionsSlot } from "@/components/chat/tabs/tab-actions-slot";
import { CanvasOutline } from "@/documents/canvas-outline";
import { DocumentConflict } from "@/documents/document-conflict";
import { HEADER_ICON_BUTTON } from "@/documents/document-header-actions";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
import { DocumentSyncStatus } from "@/documents/document-sync-status";
import { type DocumentMode, DocumentView } from "@/documents/document-view";
import { documentQuery } from "@/documents/documents-queries";
import { downloadMarkdown } from "@/documents/download-markdown";
import { useDocumentForm } from "@/documents/use-document-form";

export function ConnectedCanvasDocument({
  initial,
}: {
  readonly initial: Document;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const slot = useTabActionsSlot();
  const query = useQuery({
    ...documentQuery(initial.node.id),
    initialData: initial,
  });
  const document = query.data;
  const session = useDocumentForm(document);
  const [mode, setMode] = useState<DocumentMode>("edit");
  let status = "Synced with Slack";
  if (session.markdown !== document.markdown) {
    status = "Draft saved";
  }
  if (session.dirty) {
    status = "Unsaved changes";
  }
  if (session.save.isPending) {
    status = "Saving…";
  }
  if (session.save.isError) {
    status = "Couldn't save";
  }
  const saved = !(
    session.dirty ||
    session.save.isPending ||
    session.save.isError
  );
  if (query.isError) {
    return (
      <p className="p-10 text-ink-muted" role="alert">
        This canvas is unavailable. Reconnect Slack and try again.
      </p>
    );
  }
  const actions = (
    <>
      <DocumentSyncStatus
        document={document}
        localStatus={status}
        markdown={session.markdown}
        saved={saved}
      />
      {session.save.isError ? (
        <Button
          onClick={() => session.save.mutate(session.markdown)}
          size="compact-sm"
          variant="quiet"
        >
          Retry save
        </Button>
      ) : null}
      <DocumentConflict
        document={document}
        markdown={session.markdown}
        onResolved={session.accept}
        saved={saved}
      />
      <DocumentModeSwitch mode={mode} onMode={setMode} />
      <CopyButton
        className={HEADER_ICON_BUTTON}
        label="Copy Markdown"
        value={session.markdown}
      />
      {document.source?.url ? (
        <a
          aria-label="Open in Slack"
          className={cn(
            HEADER_ICON_BUTTON,
            "flex shrink-0 items-center justify-center outline-none focus-visible:outline-2 focus-visible:outline-ring"
          )}
          href={document.source.url}
          rel="noreferrer noopener"
          target="_blank"
          title="Open in Slack"
        >
          <ArrowSquareOutIcon aria-hidden="true" />
        </a>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label="More canvas actions"
              className={HEADER_ICON_BUTTON}
              size="icon-sm"
              variant="bare"
            />
          }
        >
          <DotsThreeIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onClick={() =>
              downloadMarkdown(document.node.name, session.markdown)
            }
          >
            Export Markdown
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
  return (
    <section
      aria-label={document.node.name}
      className="canvas-document relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {slot === null ? (
        <header className="flex h-11 shrink-0 items-center justify-end gap-1 border-border-subtle border-b pr-3">
          {actions}
        </header>
      ) : (
        createPortal(actions, slot)
      )}
      <CanvasOutline enabled={mode !== "markdown"} scrollRef={scrollRef} />
      <div
        className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]"
        data-canvas-scroll
        ref={scrollRef}
      >
        <div data-canvas-content>
          <DocumentView
            key={session.editorKey}
            layout="canvas"
            markdown={session.markdown}
            mode={mode}
            onChange={session.change}
          />
        </div>
      </div>
    </section>
  );
}
