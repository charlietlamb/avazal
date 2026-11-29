import type { CanvasCommentThread } from "@avazal/schema/documents/canvas-comments";
import type { Document } from "@avazal/schema/documents/documents";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { urlLink } from "@/chat/connect/provider-links";
import { ProviderAnchor } from "@/components/chat/surfaces/provider-anchor";
import { documentQuery } from "@/documents/api/documents-queries";
import { useCanvasEditors } from "@/documents/canvas/canvas-activity";
import { CanvasDocumentView } from "@/documents/canvas/canvas-document-view";
import { CanvasFrame } from "@/documents/canvas/canvas-frame";
import { CanvasOutline } from "@/documents/canvas/canvas-outline";
import { CanvasPeople } from "@/documents/canvas/canvas-people";
import { CanvasRemoteMarks } from "@/documents/canvas/canvas-remote-marks";
import { CanvasSyncStatus } from "@/documents/canvas/canvas-sync-status";
import { CanvasUnavailable } from "@/documents/canvas/canvas-unavailable";
import { CanvasCommentGutter } from "@/documents/canvas/comments/canvas-comment-gutter";
import { CanvasCommentsButton } from "@/documents/canvas/comments/canvas-comments-button";
import { CanvasCommentsPane } from "@/documents/canvas/comments/canvas-comments-pane";
import type { CanvasComments } from "@/documents/canvas/comments/use-canvas-comments";
import { useCommentGutter } from "@/documents/canvas/comments/use-comment-gutter";
import { useCanvasLive } from "@/documents/canvas/live/use-canvas-live";
import { useRemoteLanding } from "@/documents/canvas/live/use-remote-landing";
import { useReplacedToast } from "@/documents/canvas/live/use-replaced-toast";
import { DocumentConflict } from "@/documents/document/document-conflict";
import type { DocumentMode } from "@/documents/document/document-editors";
import {
  CANVAS_ACTIONS,
  HEADER_ICON_BUTTON,
} from "@/documents/document/document-header-actions";
import { DocumentModeSwitch } from "@/documents/document/document-mode-switch";
import { useDocumentForm } from "@/documents/document/use-document-form";
import { downloadMarkdown } from "@/documents/markdown/download-markdown";
import { SlackDocumentDirectory } from "@/documents/slack/slack-document-directory";

const NO_THREADS: readonly CanvasCommentThread[] = [];

export function ConnectedCanvasDocument({
  available = true,
  comments = null,
  initial,
}: {
  readonly available?: boolean;
  readonly comments?: CanvasComments | null;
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
  const gutter = useCommentGutter(
    marksRef,
    session.markdown,
    comments?.threads ?? NO_THREADS
  );
  const commenting = comments !== null && mode !== "markdown";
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
      {comments === null ? null : <CanvasCommentsButton comments={comments} />}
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
            <IconButton aria-label={CANVAS_ACTIONS.more.label} look="header" />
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
        <SidePane.Layout
          pane={
            comments?.inline ? (
              <CanvasCommentsPane target={comments.target} />
            ) : null
          }
        >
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
              <div
                className="relative flex flex-1 flex-col"
                onPointerLeave={commenting ? gutter.onPointerLeave : undefined}
                onPointerMove={commenting ? gutter.onPointerMove : undefined}
                ref={marksRef}
              >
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
                {commenting ? (
                  <CanvasCommentGutter
                    comments={comments}
                    hovered={gutter.hovered}
                    markers={gutter.markers}
                  />
                ) : null}
              </div>
            </SlackDocumentDirectory>
          </CanvasFrame>
        </SidePane.Layout>
      </div>
    </>
  );
}
