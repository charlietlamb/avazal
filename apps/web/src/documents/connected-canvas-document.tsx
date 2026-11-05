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
import { useCanvasEditors } from "@/documents/canvas-activity";
import { CanvasFrame } from "@/documents/canvas-frame";
import { CanvasOutline } from "@/documents/canvas-outline";
import { CanvasPeople } from "@/documents/canvas-people";
import { CanvasRemoteMarks } from "@/documents/canvas-remote-marks";
import { CanvasSyncStatus } from "@/documents/canvas-sync-status";
import { CanvasUnavailable } from "@/documents/canvas-unavailable";
import { DocumentConflict } from "@/documents/document-conflict";
import { HEADER_ICON_BUTTON } from "@/documents/document-header-actions";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
import { type DocumentMode, DocumentView } from "@/documents/document-view";
import { documentQuery } from "@/documents/documents-queries";
import { downloadMarkdown } from "@/documents/download-markdown";
import { SlackDocumentDirectory } from "@/documents/slack-document-directory";
import { useCanvasLive } from "@/documents/use-canvas-live";
import { useDocumentForm } from "@/documents/use-document-form";
import { useRemoteLanding } from "@/documents/use-remote-landing";
import { useReplacedToast } from "@/documents/use-replaced-toast";

export function ConnectedCanvasDocument({
  available = true,
  initial,
}: {
  readonly available?: boolean;
  readonly initial: Document;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const query = useQuery({
    ...documentQuery(initial.node.id),
    initialData: initial,
  });
  const document = query.data;
  const session = useDocumentForm(document);
  const [mode, setMode] = useState<DocumentMode>("edit");
  const marksRef = useRef<HTMLDivElement>(null);
  const live = useCanvasLive(document, session);
  const { editing, people } = useCanvasEditors(document.source?.remoteId);
  const editor = editing[0]?.memberId;
  const landing = useRemoteLanding(document.markdown, session.markdown);
  useReplacedToast({
    document,
    editor: people[0]?.memberId,
    onRestored: (result) => session.accept(result),
    operation: live.operation,
  });
  const actions = (
    <>
      <CanvasPeople editing={editing} people={people} />
      <CanvasSyncStatus state={live.state} />
      <DocumentConflict
        document={document}
        markdown={session.markdown}
        onResolved={session.accept}
        paused={live.paused}
        saved={live.saved}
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
    <>
      {query.isError ? (
        <CanvasUnavailable
          error={query.error}
          name={document.node.name}
          onRetry={() => query.refetch()}
          retrying={query.isFetching}
          url={document.source?.url ?? null}
        />
      ) : null}
      <div className="contents" hidden={query.isError}>
        <CanvasFrame
          actions={available && !query.isError ? actions : null}
          label={document.node.name}
          outline={
            <CanvasOutline
              enabled={mode !== "markdown"}
              scrollRef={scrollRef}
            />
          }
          scrollRef={scrollRef}
        >
          <SlackDocumentDirectory
            markdown={session.markdown}
            workspaceId={document.source?.workspaceId}
          >
            <div className="relative flex flex-1 flex-col" ref={marksRef}>
              <DocumentView
                key={session.editorKey}
                layout="canvas"
                markdown={session.markdown}
                mode={mode}
                onChange={session.change}
              />
              <CanvasRemoteMarks
                container={marksRef}
                editor={editor}
                landing={landing}
                markdown={session.markdown}
              />
            </div>
          </SlackDocumentDirectory>
        </CanvasFrame>
      </div>
    </>
  );
}
