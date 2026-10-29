import { useForm, useStore } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { useFixtureSidebarData } from "@/components/dev/use-fixture-sidebar-data";
import { DocumentBreadcrumb } from "@/documents/document-breadcrumb";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
import { type DocumentMode, DocumentView } from "@/documents/document-view";
import { fileAncestors } from "@/documents/file-tree";
import {
  FILES_FIXTURE,
  PILOT_ID,
  PILOT_MARKDOWN,
} from "@/documents/files-fixtures";
import { FilesScreen } from "@/documents/files-screen";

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
      onEmpty={() => setMode("edit")}
      onSelect={() => undefined}
      user={PREVIEW_USER}
    >
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-11 shrink-0 items-center gap-2 border-border-subtle border-b pr-3 pl-5">
          <DocumentBreadcrumb trail={fileAncestors(FILES_FIXTURE, PILOT_ID)} />
          <span className="flex-1" />
          <DocumentModeSwitch mode={mode} onMode={setMode} />
        </header>
        <DocumentView
          markdown={markdown}
          mode={mode}
          onChange={(value) => form.setFieldValue("markdown", value)}
        />
      </section>
    </FilesScreen>
  );
}
