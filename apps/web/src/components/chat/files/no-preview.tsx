import type { FileEntry } from "@avazal/schema/chat/surfaces";
import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { Link } from "@tanstack/react-router";
import { fileTitle } from "@/chat/media/file-kinds";
import { panelSearch } from "@/chat/search/chat-search-patches";
import { FileKindIcon } from "@/components/chat/files/file-kind-icon";

export function NoPreview({
  entry,
  failed = false,
}: {
  readonly entry: FileEntry;
  readonly failed?: boolean;
}) {
  const opens = entry.kind === "canvases" || entry.kind === "lists";
  return (
    <EmptyState variant="surface">
      <EmptyState.Icon>
        <FileKindIcon file={entry.file} />
      </EmptyState.Icon>
      <EmptyState.Title>{fileTitle(entry.file)}</EmptyState.Title>
      <EmptyState.Description>
        {opens
          ? `Open this ${entry.kind === "canvases" ? "canvas" : "list"} in its own tab.`
          : failedCopy(failed)}
      </EmptyState.Description>
      {opens ? (
        <EmptyState.Actions>
          <Button
            nativeButton={false}
            render={
              <Link
                search={panelSearch(
                  entry.kind === "canvases"
                    ? { kind: "canvas", fileId: entry.file.id }
                    : { kind: "list", fileId: entry.file.id }
                )}
                to="."
              />
            }
            size="mail"
            variant="line"
          >
            Open {entry.kind === "canvases" ? "canvas" : "list"}
          </Button>
        </EmptyState.Actions>
      ) : null}
    </EmptyState>
  );
}

const failedCopy = (failed: boolean) =>
  failed
    ? "This preview couldn't load. You can still download the file."
    : "There's no preview for this file type.";
