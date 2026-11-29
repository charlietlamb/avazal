import type {
  ArtifactItem,
  ArtifactKind,
} from "@avazal/schema/agents/runs/artifacts";
import { artifactItemPath } from "@avazal/schema/api/agents/artifacts";
import { sharedItemPath } from "@avazal/schema/api/viewables";
import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import type { ShareToken } from "@avazal/schema/refs/viewable-share";

export interface ArtifactContent {
  readonly itemPath: (index: number, download?: boolean) => string;
  readonly items: readonly ArtifactItem[];
  readonly kind: ArtifactKind;
  readonly title: string;
}

type ArtifactFields = Omit<ArtifactContent, "itemPath">;

export const memberArtifact = (
  summary: SummaryOf<"Artifact">
): ArtifactContent => ({
  items: summary.items,
  kind: summary.kind,
  title: summary.title,
  itemPath: (index, download) => artifactItemPath(summary.id, index, download),
});

export const sharedArtifact = (
  token: ShareToken,
  { items, kind, title }: ArtifactFields
): ArtifactContent => ({
  items,
  kind,
  title,
  itemPath: (index, download) => sharedItemPath(token, index, download),
});
