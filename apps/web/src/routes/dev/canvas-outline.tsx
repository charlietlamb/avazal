import { useForm, useStore } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { CanvasOutline } from "@/documents/canvas-outline";
import { DocumentModeSwitch } from "@/documents/document-mode-switch";
import { type DocumentMode, DocumentView } from "@/documents/document-view";
import {
  PILOT_MARKDOWN,
  SLACK_CANVAS_MARKDOWN,
  TYPOGRAPHY_MARKDOWN,
} from "@/documents/files-fixtures";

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
  }),
  ssr: false,
  component: CanvasOutlinePreview,
});

function CanvasOutlinePreview() {
  const { sample, file } = Route.useSearch();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<DocumentMode>("edit");
  const form = useForm({
    defaultValues: { markdown: SAMPLES[sample] },
  });
  const markdown = useStore(form.store, (state) => state.values.markdown);
  return (
    <main className="flex h-dvh bg-background p-4 text-ink">
      <section className="canvas-document relative flex min-h-0 min-w-0 flex-1 flex-col rounded-xl border border-border">
        <CanvasOutline enabled={mode !== "markdown"} scrollRef={scrollRef} />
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
            <DocumentView
              layout={file ? "file" : "canvas"}
              markdown={markdown}
              mode={mode}
              onChange={(value) => form.setFieldValue("markdown", value)}
            />
          </div>
        </div>
      </section>
    </main>
  );
}
