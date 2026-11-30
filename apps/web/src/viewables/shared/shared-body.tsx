import type {
  SharedViewable,
  ShareToken,
} from "@avazal/schema/refs/viewable-share";
import { ArtifactBody } from "@/viewables/artifacts/artifact-body";
import { sharedArtifact } from "@/viewables/artifacts/artifact-content";
import { SharedCanvas } from "@/viewables/shared/shared-canvas";
import { SharedTodo } from "@/viewables/shared/shared-todo";

export function SharedBody({
  shared,
  token,
}: {
  readonly shared: SharedViewable;
  readonly token: ShareToken;
}) {
  switch (shared._tag) {
    case "Canvas":
      return <SharedCanvas html={shared.html} title={shared.title} />;
    case "Todo":
      return (
        <SharedTodo
          done={shared.done}
          fields={shared.fields}
          title={shared.title}
        />
      );
    case "Artifact":
      return <ArtifactBody artifact={sharedArtifact(token, shared)} />;
    default:
      return shared satisfies never;
  }
}
