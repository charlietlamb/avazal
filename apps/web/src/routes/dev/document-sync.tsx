import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { PLACEHOLDER_CONVERSATION } from "@/chat/view/placeholders";
import {
  TabActionsSlot,
  useTabActionsStore,
} from "@/components/chat/tabs/tab-actions-slot";
import { useFixtureSidebarData } from "@/components/dev/hooks/use-fixture-sidebar-data";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { documentQuery } from "@/documents/api/documents-queries";
import { DocumentHistory } from "@/documents/document/history/document-history";
import { OpenDocument } from "@/documents/document/open-document";
import { FilePropertiesDialog } from "@/documents/files/file-properties-dialog";
import { FilesScreen } from "@/documents/files/files-screen";
import { SlackCanvasDocument } from "@/documents/slack/slack-canvas-document";

const QA_CONVERSATION = {
  ...PLACEHOLDER_CONVERSATION,
  id: ConversationId.make("chcv_qa"),
  workspaceId: ChatWorkspaceId.make("chws_qa"),
};

export const Route = createFileRoute("/dev/document-sync")({
  validateSearch: (search) => ({
    source: search.source === true || search.source === "true",
    tabBar: search.tabBar === true || search.tabBar === "true",
  }),
  ssr: false,
  component: DocumentSyncFixture,
});
function DocumentSyncFixture() {
  useFixtureSidebarData();
  const { source, tabBar } = Route.useSearch();
  const slot = useTabActionsStore();
  const attachActions = useCallback(
    (element: HTMLElement | null) => {
      slot.set(element);
    },
    [slot]
  );
  const id = DocumentId.make(source ? "doc_source" : "doc_native");
  const document = useQuery(documentQuery(id));
  const [dialog, setDialog] = useState<
    "create" | "history" | "properties" | null
  >(null);
  const nodes = document.data === undefined ? [] : [document.data.node];
  return (
    <FilesScreen
      active={id}
      nodes={nodes}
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
            ref={attachActions}
            role="toolbar"
          />
        ) : null}
        {source ? (
          <TabActionsSlot value={tabBar ? slot : null}>
            <SlackCanvasDocument
              conversation={QA_CONVERSATION}
              fallback={<p>Source unavailable</p>}
              fileId={ExternalId.make("FTEST")}
              workspaceId={ChatWorkspaceId.make("chws_qa")}
            />
          </TabActionsSlot>
        ) : (
          <OpenDocument
            id={id}
            nodes={nodes}
            onHistory={() => setDialog("history")}
            onProperties={() => setDialog("properties")}
          />
        )}
        {dialog === "history" ? (
          <DocumentHistory id={id} onClose={() => setDialog(null)} />
        ) : null}
        <DialogPresence value={dialog === "create"}>
          {() => (
            <FilePropertiesDialog
              dialog={{ kind: "create", type: "file", parentId: null }}
              nodes={[]}
              onClose={() => setDialog(null)}
              onSaved={() => undefined}
            />
          )}
        </DialogPresence>
        <DialogPresence
          value={dialog === "properties" ? document.data?.node : null}
        >
          {(node) => (
            <FilePropertiesDialog
              dialog={{ kind: "properties", node }}
              nodes={[]}
              onClose={() => setDialog(null)}
              onSaved={() => undefined}
            />
          )}
        </DialogPresence>
      </div>
    </FilesScreen>
  );
}
