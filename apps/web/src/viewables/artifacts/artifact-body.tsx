import type { ArtifactKind } from "@avazal/schema/agents/runs/artifacts";
import type { ComponentType } from "react";
import type { ArtifactContent } from "@/viewables/artifacts/artifact-content";
import { ArtifactFile } from "@/viewables/artifacts/artifact-file";
import { ArtifactImages } from "@/viewables/artifacts/artifact-images";
import { ArtifactPage } from "@/viewables/artifacts/artifact-page";
import { ArtifactReport } from "@/viewables/artifacts/artifact-report";

const BODIES: {
  readonly [K in ArtifactKind]: ComponentType<{
    readonly artifact: ArtifactContent;
  }>;
} = {
  page: ArtifactPage,
  images: ArtifactImages,
  report: ArtifactReport,
  file: ArtifactFile,
};

export function ArtifactBody({
  artifact,
}: {
  readonly artifact: ArtifactContent;
}) {
  const Body = BODIES[artifact.kind];
  return <Body artifact={artifact} />;
}
