import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { DocumentId } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { TabActionsSlot } from "@/components/chat/tabs/tab-actions-slot";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { useFixtureSidebarData } from "@/components/dev/use-fixture-sidebar-data";
import { DocumentHistory } from "@/documents/document-history";
import { documentQuery } from "@/documents/documents-queries";
import { FilePropertiesDialog } from "@/documents/file-properties-dialog";
import { FilesScreen } from "@/documents/files-screen";
import { OpenDocument } from "@/documents/open-document";
import { SlackCanvasDocument } from "@/documents/slack-canvas-document";

export const Route = createFileRoute("/dev/document-sync")({
  ssr: false,
  validateSearch: (search) => ({
    source: search.source === true || search.source === "true",
    tabBar: search.tabBar === true || search.tabBar === "true",
  }),
  component: DocumentSyncFixture,
});
function DocumentSyncFixture() {
  useFixtureSidebarData();
  const { source, tabBar } = Route.useSearch();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const id = DocumentId.make(source ? "doc_source" : "doc_native");
  const document = useQuery(documentQuery(id));
  const [dialog, setDialog] = useState<
    "create" | "history" | "properties" | null
  >(null);
  if (document.data === undefined) {
    return <p>Loading document…</p>;
  }
  return (
    <FilesScreen
      active={id}
      nodes={document.data ? [document.data.node] : []}
      onCreate={() => setDialog("create")}
      onSelect={() => undefined}
      tab={id}
      user={PREVIEW_USER}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Link className="p-2" to="/dev/files">
          Leave document fixture
        </Link>
        <Button onClick={() => setDialog("properties")} size="sm">
          Document properties fixture
        </Button>
        {tabBar ? (
          <div
            aria-label="Tab actions fixture"
            className="flex items-center justify-end gap-1"
            ref={setSlot}
            role="toolbar"
          />
        ) : null}
        {source ? (
          <TabActionsSlot value={tabBar ? slot : null}>
            <SlackCanvasDocument
              conversationId={ConversationId.make("chcv_qa")}
              fallback={<p>Source unavailable</p>}
              fileId={ExternalId.make("FTEST")}
              workspaceId={ChatWorkspaceId.make("chws_qa")}
            />
          </TabActionsSlot>
        ) : (
          <OpenDocument
            id={id}
            nodes={[document.data.node]}
            onHistory={() => setDialog("history")}
            onProperties={() => setDialog("properties")}
          />
        )}
        {dialog === "history" ? (
          <DocumentHistory id={id} onClose={() => setDialog(null)} />
        ) : null}
        {dialog === "create" || dialog === "properties" ? (
          <FilePropertiesDialog
            dialog={
              dialog === "create"
                ? { kind: "create", type: "file", parentId: null }
                : { kind: "properties", node: document.data.node }
            }
            nodes={[]}
            onClose={() => setDialog(null)}
            onSaved={() => undefined}
          />
        ) : null}
      </div>
    </FilesScreen>
  );
}
