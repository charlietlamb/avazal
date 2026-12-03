import type { ViewableKind } from "@avazal/schema/refs/viewable";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { DocumentCrumb } from "@/viewables/document-crumb";
import { ViewableTile } from "@/viewables/viewable-tile";

export function ViewableHeading({
  kind,
  title,
  workspaceName,
}: {
  readonly kind: ViewableKind;
  readonly title: string;
  readonly workspaceName: string | null;
}) {
  const { inPane } = usePaneScope();
  return (
    <>
      {inPane ? null : <DocumentCrumb workspaceName={workspaceName} />}
      {kind === "todo" ? null : (
        <ViewableTile kind={kind} size={inPane ? "sm" : "xs"} />
      )}
      <h1
        className="min-w-0 shrink truncate font-medium text-ink text-label"
        data-pane-title={inPane ? "" : undefined}
        dir="auto"
      >
        {title}
      </h1>
    </>
  );
}
