import { useQuery } from "@tanstack/react-query";
import { Markdown } from "@/components/agents/thread/markdown";
import type { ArtifactContent } from "@/viewables/artifacts/artifact-content";
import { artifactTextQuery } from "@/viewables/artifacts/artifact-queries";
import { ArtifactUnavailable } from "@/viewables/artifacts/artifact-unavailable";

export function ArtifactReport({
  artifact,
}: {
  readonly artifact: ArtifactContent;
}) {
  const text = useQuery(artifactTextQuery(artifact.itemPath(0)));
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
