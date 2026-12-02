import type {
  SharedDocument,
  ShareToken,
} from "@avazal/schema/refs/viewable-share";
import { CanvasTitle } from "@/components/chat/tabs/canvas/canvas-title";
import { ArtifactBody } from "@/viewables/artifacts/artifact-body";
import { sharedArtifact } from "@/viewables/artifacts/artifact-content";
import { DocumentByline } from "@/viewables/shared/document-byline";
import { SharedCanvas } from "@/viewables/shared/shared-canvas";
import { SharedList } from "@/viewables/shared/shared-list";
import { SharedTodo } from "@/viewables/shared/shared-todo";

export function SharedBody({
  document: { author, content, updatedAt, workspace },
  token,
}: {
  readonly document: SharedDocument;
  readonly token: ShareToken;
}) {
  const byline = <DocumentByline author={author} updatedAt={updatedAt} />;
  switch (content._tag) {
    case "Canvas":
      return (
        <SharedCanvas
          author={author}
          html={content.html}
          title={content.title}
          token={token}
          updatedAt={updatedAt}
        />
      );
    case "List":
      return (
        <SharedList
          author={author}
          source={content.source}
          workspace={workspace}
        />
      );
    case "Todo":
      return (
        <SharedTodo
          byline={byline}
          done={content.done}
          fields={content.fields}
          title={content.title}
        />
      );
    case "Artifact":
      return (
        <>
          <div className="mx-auto flex w-full max-w-180 flex-col gap-3 px-8 pt-12">
            <CanvasTitle>{content.title}</CanvasTitle>
            {byline}
          </div>
          <ArtifactBody artifact={sharedArtifact(token, content)} />
        </>
      );
    default:
      return content satisfies never;
  }
}
