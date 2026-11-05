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
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { urlLink } from "@/chat/provider-links";
import { ProviderAnchor } from "@/components/chat/surfaces/provider-anchor";
import { useCanvasEditors } from "@/documents/canvas-activity";
import { CanvasDocumentView } from "@/documents/canvas-document-view";
import { CanvasFrame } from "@/documents/canvas-frame";
import { CanvasOutline } from "@/documents/canvas-outline";
import { CanvasPeople } from "@/documents/canvas-people";
import { CanvasRemoteMarks } from "@/documents/canvas-remote-marks";
import { CanvasSyncStatus } from "@/documents/canvas-sync-status";
import { CanvasUnavailable } from "@/documents/canvas-unavailable";
import { DocumentConflict } from "@/documents/document-conflict";
import type { DocumentMode } from "@/documents/document-editors";
import {
  CANVAS_ACTIONS,
  HEADER_ICON_BUTTON,
} from "@/documents/document-header-actions";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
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
        label={CANVAS_ACTIONS.copy.label}
        value={session.markdown}
      />
      {document.source?.url ? (
        <ProviderAnchor
          aria-label={CANVAS_ACTIONS.slack.label}
          className={cn(
            HEADER_ICON_BUTTON,
            "flex shrink-0 items-center justify-center outline-none focus-visible:outline-2 focus-visible:outline-ring"
          )}
          link={urlLink(document.source.url)}
          title={CANVAS_ACTIONS.slack.label}
        >
          <CANVAS_ACTIONS.slack.icon aria-hidden="true" />
        </ProviderAnchor>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={CANVAS_ACTIONS.more.label}
              className={HEADER_ICON_BUTTON}
              size="icon-sm"
              variant="bare"
            />
          }
        >
          <CANVAS_ACTIONS.more.icon aria-hidden="true" />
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
              <CanvasDocumentView
                key={session.editorKey}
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
