import { CanvasSkeleton } from "@/documents/canvas/canvas-skeleton";
import { ViewableActionsPlaceholder } from "@/viewables/viewable-actions-placeholder";
import { ViewableBar } from "@/viewables/viewable-bar";

export function ViewableLoading() {
  return (
    <section
      aria-busy="true"
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-panel"
      data-viewable-loading=""
    >
      <ViewableBar actions={<ViewableActionsPlaceholder />}>
        <span className="skeleton-block h-3 w-40 rounded-sm" />
      </ViewableBar>
      <div className="min-h-0 flex-1 overflow-hidden [scrollbar-gutter:stable_both-edges]">
        <CanvasSkeleton />
      </div>
    </section>
  );
}
