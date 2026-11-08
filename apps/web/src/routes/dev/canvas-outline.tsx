import { useForm, useStore } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { SurfacesBackendContext } from "@/chat/surfaces/surfaces-backend";
import {
  ChatDirectoryContext,
  useChatDirectory,
} from "@/components/chat/shell/chat-context";
import { fixtureSurfacesBackend } from "@/components/dev/chat/backends/chat-surfaces-backend";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat/fixtures/chat-fixture-board";
import {
  PILOT_MARKDOWN,
  SLACK_CANVAS_MARKDOWN,
  TYPOGRAPHY_MARKDOWN,
} from "@/components/dev/files-fixtures";
import { CanvasDocumentView } from "@/documents/canvas/canvas-document-view";
import { CanvasOutline } from "@/documents/canvas/canvas-outline";
import type { DocumentMode } from "@/documents/document/document-editors";
import { DocumentModeSwitch } from "@/documents/document/document-mode-switch";
import { DocumentReader } from "@/documents/document/document-reader";
import { FileDocumentView } from "@/documents/files/file-document-view";

type Sample = "pilot" | "slack" | "typography";

const SAMPLES: Readonly<Record<Sample, string>> = {
  pilot: PILOT_MARKDOWN,
  slack: SLACK_CANVAS_MARKDOWN,
  typography: TYPOGRAPHY_MARKDOWN,
};

const sampleOf = (value: unknown): Sample => {
  if (value === "slack") {
    return "slack";
  }
  return value === true || value === "typography" ? "typography" : "pilot";
};

export const Route = createFileRoute("/dev/canvas-outline")({
  validateSearch: (search) => ({
    sample: sampleOf(search.sample),
    file: search.file === true || search.file === "true",
    reader: search.reader === true || search.reader === "true",
  }),
  ssr: false,
  component: CanvasOutlinePreview,
});

function CanvasOutlinePreview() {
  const { sample, file, reader } = Route.useSearch();
  const directory = useChatDirectory();
  const [backend] = useState(() => fixtureSurfacesBackend());
  const scrollRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<DocumentMode>("edit");
  const ViewOf = file ? FileDocumentView : CanvasDocumentView;
  const form = useForm({
    defaultValues: { markdown: SAMPLES[sample] },
  });
  const markdown = useStore(form.store, (state) => state.values.markdown);
  return (
    <SurfacesBackendContext value={backend}>
      <ChatDirectoryContext
        value={{ ...directory, workspaceId: FIXTURE_WORKSPACE_ID }}
      >
        <main className="flex h-dvh bg-background p-4 text-ink">
          <section className="canvas-document relative flex min-h-0 min-w-0 flex-1 flex-col rounded-xl border border-border">
            <CanvasOutline
              enabled={mode !== "markdown"}
              scrollRef={scrollRef}
            />
            <div
              className="min-h-0 flex-1 overflow-y-auto"
              data-canvas-scroll
              ref={scrollRef}
            >
              <div data-canvas-content>
                <header className="mx-auto flex w-170 max-w-full items-center justify-between px-6 py-6">
                  <span className="text-ink-muted text-xs">Local preview</span>
                  <DocumentModeSwitch mode={mode} onMode={setMode} />
                </header>
                {reader && mode !== "markdown" ? (
                  <div
                    className="flex min-h-0 flex-1 justify-center"
                    data-document-layout={file ? "file" : "canvas"}
                  >
                    <div className="document-edit-frame flex w-full flex-col">
                      <DocumentReader markdown={markdown} />
                    </div>
                  </div>
                ) : (
                  <ViewOf
                    markdown={markdown}
                    mode={mode}
                    onChange={(value) => form.setFieldValue("markdown", value)}
                  />
                )}
              </div>
            </div>
          </section>
        </main>
      </ChatDirectoryContext>
    </SurfacesBackendContext>
  );
}
