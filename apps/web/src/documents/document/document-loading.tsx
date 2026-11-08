import type { FileNode } from "@avazal/schema/documents/documents";
import { CanvasSkeleton } from "@/documents/canvas/canvas-skeleton";
import { DocumentHeader } from "@/documents/document/document-header";
import { DocumentSaveIndicator } from "@/documents/document/document-save-indicator";

const idle = () => undefined;

export function DocumentLoading({
  trail,
}: {
  readonly trail: readonly Pick<FileNode, "id" | "name">[];
}) {
  return (
    <section
      aria-busy="true"
      aria-label="Opening document"
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      inert
    >
      <DocumentHeader
        markdown=""
        mode="edit"
        onHistory={idle}
        onMode={idle}
        onProperties={idle}
        status={<DocumentSaveIndicator status="Opening…" />}
        trail={trail}
      />
      <div
        className="flex min-h-0 flex-1 justify-center overflow-y-auto [scrollbar-gutter:stable_both-edges]"
        data-document-layout="file"
      >
        <div className="document-edit-frame flex w-full min-w-0 max-w-full flex-col">
          <CanvasSkeleton />
        </div>
      </div>
    </section>
  );
}
