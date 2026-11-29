import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { useQuery } from "@tanstack/react-query";
import { Markdown } from "@/components/agents/thread/markdown";
import { artifactTextQuery } from "@/viewables/artifacts/artifact-queries";
import { ArtifactUnavailable } from "@/viewables/artifacts/artifact-unavailable";

/* Paper V4: a report reads like a message, through the same markdown renderer. */
export function ArtifactReport({
  summary,
}: {
  readonly summary: SummaryOf<"Artifact">;
}) {
  const text = useQuery(artifactTextQuery(summary.id));
  if (text.isError) {
    return <ArtifactUnavailable onRetry={() => text.refetch()} />;
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" data-artifact-report="">
      <div className="mx-auto flex max-w-180 flex-col gap-3 px-8 pt-6 pb-12 text-ink-body text-sm">
        {text.data === undefined ? null : <Markdown text={text.data} />}
      </div>
    </div>
  );
}
