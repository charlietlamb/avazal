import {
  type ArtifactItem,
  type ArtifactKind,
  totalSize,
} from "@avazal/schema/agents/runs/artifacts";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import { VIEWABLE_KINDS } from "@/viewables/viewable-kinds";

export const artifactMeta = (
  kind: ArtifactKind,
  items: readonly ArtifactItem[]
) => {
  if (kind === "images") {
    return items.length === 1 ? "1 image" : `${items.length} images`;
  }
  return kind === "file"
    ? formatSize(totalSize(items))
    : VIEWABLE_KINDS[kind].noun;
};
