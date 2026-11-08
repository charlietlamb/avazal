import { useForm, useStore } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  FILES_FIXTURE,
  PILOT_ID,
  PILOT_MARKDOWN,
} from "@/components/dev/files-fixtures";
import { useFixtureSidebarData } from "@/components/dev/hooks/use-fixture-sidebar-data";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import type { DocumentMode } from "@/documents/document/document-editors";
import { DocumentHeader } from "@/documents/document/document-header";
import { DocumentSaveIndicator } from "@/documents/document/document-save-indicator";
import { FileDocumentView } from "@/documents/files/file-document-view";
import { fileAncestors } from "@/documents/files/file-tree";
import { FilesScreen } from "@/documents/files/files-screen";

export const Route = createFileRoute("/dev/files")({
  component: DevFiles,
  ssr: false,
});
function DevFiles() {
  useFixtureSidebarData();
  const [mode, setMode] = useState<DocumentMode>("edit");
  const form = useForm({ defaultValues: { markdown: PILOT_MARKDOWN } });
  const markdown = useStore(form.store, (state) => state.values.markdown);
  return (
    <FilesScreen
      active={PILOT_ID}
      nodes={FILES_FIXTURE}
      onCreate={() => setMode("markdown")}
      onSelect={() => undefined}
      tab={PILOT_ID}
      user={PREVIEW_USER}
    >
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <DocumentHeader
          markdown={markdown}
          mode={mode}
          onHistory={() => undefined}
          onMode={setMode}
          onProperties={() => undefined}
          status={<DocumentSaveIndicator status="Synced with Slack" />}
          trail={fileAncestors(FILES_FIXTURE, PILOT_ID)}
        />
        <FileDocumentView
          markdown={markdown}
          mode={mode}
          onChange={(value) => form.setFieldValue("markdown", value)}
        />
      </section>
    </FilesScreen>
  );
}
