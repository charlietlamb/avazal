import type { ArtifactKind } from "@avazal/schema/agents/runs/artifacts";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import type { ComponentType } from "react";
import { ArtifactFile } from "@/viewables/artifacts/artifact-file";
import { ArtifactImages } from "@/viewables/artifacts/artifact-images";
import { ArtifactPage } from "@/viewables/artifacts/artifact-page";
import { ArtifactReport } from "@/viewables/artifacts/artifact-report";

const BODIES: {
  readonly [K in ArtifactKind]: ComponentType<{
    readonly summary: SummaryOf<"Artifact">;
  }>;
} = {
  page: ArtifactPage,
  images: ArtifactImages,
  report: ArtifactReport,
  file: ArtifactFile,
};

export function ArtifactBody({
  summary,
}: {
  readonly summary: SummaryOf<"Artifact">;
}) {
  const Body = BODIES[summary.kind];
  return <Body summary={summary} />;
}
